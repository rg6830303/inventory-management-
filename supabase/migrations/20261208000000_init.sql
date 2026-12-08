-- =====================================================================
-- Manufacturing Inventory Management — initial schema
-- Model (inspired by ERPNext Item/Warehouse/BOM/Stock Ledger and
-- Odoo/InvenTree production flows):
--   items          : every stockable thing (raw, consumables, packaging, WIP, finished)
--   locations      : buckets where stock physically sits (raw store, stage buckets, FG)
--   systems        : a manufacturing system / production line (e.g. "Banyan Underwear")
--   stages         : ordered processes (buckets) inside a system
--   stage_inputs   : bill of materials per stage, quantity per unit processed
--   transactions   : header of every stock event (receipt, sale, transfer, production...)
--   stock_moves    : immutable signed ledger lines; stock = SUM(qty)
-- All stock-changing writes go through SECURITY DEFINER functions so that
-- the ledger stays balanced and negative stock is prevented atomically.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- enums ----------------------------------------------------
do $$ begin
  create type public.item_category as enum ('raw','consumable','packaging','wip','finished','other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.location_kind as enum ('store','stage','finished','other');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.txn_type as enum ('receipt','sale','issue','transfer','adjustment','production','reversal');
exception when duplicate_object then null; end $$;

-- ---------- settings -------------------------------------------------
create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  company_name text not null default 'My Manufacturing Co.',
  allow_negative_stock boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (true) on conflict do nothing;

-- ---------- master data ----------------------------------------------
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  category public.item_category not null default 'raw',
  uom text not null default 'pcs',
  reorder_level numeric(18,4) not null default 0 check (reorder_level >= 0),
  unit_cost numeric(18,4) not null default 0 check (unit_cost >= 0),
  sale_price numeric(18,4) not null default 0 check (sale_price >= 0),
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists items_category_idx on public.items(category);

create table if not exists public.systems (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind public.location_kind not null default 'store',
  system_id uuid references public.systems(id) on delete set null,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.stages (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  seq integer not null default 1,
  name text not null,
  description text,
  output_item_id uuid references public.items(id) on delete restrict,
  location_id uuid not null references public.locations(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists stages_system_idx on public.stages(system_id, seq);

create table if not exists public.stage_inputs (
  id uuid primary key default gen_random_uuid(),
  stage_id uuid not null references public.stages(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  qty_per_unit numeric(18,6) not null check (qty_per_unit > 0),
  note text,
  unique (stage_id, item_id)
);

-- ---------- ledger ---------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  type public.txn_type not null,
  ref text,
  note text,
  system_id uuid references public.systems(id) on delete set null,
  stage_id uuid references public.stages(id) on delete set null,
  input_qty numeric(18,4),
  output_qty numeric(18,4),
  reversed_by uuid references public.transactions(id),
  reverses uuid references public.transactions(id),
  created_by uuid default auth.uid(),
  created_by_email text,
  created_at timestamptz not null default now()
);
create index if not exists transactions_created_idx on public.transactions(created_at desc);
create index if not exists transactions_type_idx on public.transactions(type);

create table if not exists public.stock_moves (
  id bigint generated always as identity primary key,
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  item_id uuid not null references public.items(id) on delete restrict,
  location_id uuid not null references public.locations(id) on delete restrict,
  qty numeric(18,4) not null check (qty <> 0),
  unit_cost numeric(18,4) not null default 0,
  role text not null default 'line', -- line | consume | wip_in | output | scrap
  created_at timestamptz not null default now()
);
create index if not exists stock_moves_item_loc_idx on public.stock_moves(item_id, location_id);
create index if not exists stock_moves_txn_idx on public.stock_moves(transaction_id);

-- ---------- views ----------------------------------------------------
create or replace view public.stock_levels with (security_invoker = true) as
  select m.item_id, m.location_id, sum(m.qty)::numeric(18,4) as qty
  from public.stock_moves m
  group by m.item_id, m.location_id
  having sum(m.qty) <> 0;

create or replace view public.item_stock with (security_invoker = true) as
  select i.*,
         coalesce(s.total, 0)::numeric(18,4) as total_qty,
         (coalesce(s.total, 0) * i.unit_cost)::numeric(18,2) as stock_value,
         (i.reorder_level > 0 and coalesce(s.total, 0) <= i.reorder_level) as is_low
  from public.items i
  left join (select item_id, sum(qty) as total from public.stock_moves group by item_id) s
    on s.item_id = i.id;

-- ---------- updated_at trigger ---------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

drop trigger if exists items_touch on public.items;
create trigger items_touch before update on public.items
  for each row execute function public.touch_updated_at();

-- =====================================================================
-- Stock functions
-- =====================================================================

-- current on-hand quantity of item at location
create or replace function public.on_hand(p_item uuid, p_location uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(qty), 0) from public.stock_moves
  where item_id = p_item and location_id = p_location;
$$;

-- raise if any (item, location) touched by txn is negative (unless allowed)
create or replace function public._assert_non_negative(p_txn uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  if (select allow_negative_stock from public.app_settings where id) then
    return;
  end if;
  for r in
    select i.name as item_name, i.uom, l.name as loc_name,
           (select coalesce(sum(qty),0) from public.stock_moves sm
             where sm.item_id = t.item_id and sm.location_id = t.location_id) as bal
    from (select distinct item_id, location_id from public.stock_moves where transaction_id = p_txn) t
    join public.items i on i.id = t.item_id
    join public.locations l on l.id = t.location_id
  loop
    if r.bal < 0 then
      raise exception 'Insufficient stock: % at "%" would become % %',
        r.item_name, r.loc_name, trim_scale(round(r.bal, 4)), r.uom
        using errcode = 'P0001';
    end if;
  end loop;
end $$;

create or replace function public._require_user()
returns void language plpgsql stable as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
end $$;

create or replace function public._new_txn(
  p_type public.txn_type, p_ref text, p_note text,
  p_system uuid default null, p_stage uuid default null,
  p_in numeric default null, p_out numeric default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into public.transactions(type, ref, note, system_id, stage_id, input_qty, output_qty, created_by, created_by_email)
  values (p_type, nullif(trim(p_ref),''), nullif(trim(p_note),''), p_system, p_stage, p_in, p_out,
          auth.uid(), (select email from auth.users where id = auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- post_transaction: receipt | sale | issue | transfer | adjustment
-- p_lines: [{item_id, location_id, qty, to_location_id?, unit_cost?}]
--   receipt    : +qty into location_id
--   sale/issue : -qty from location_id
--   transfer   : -qty from location_id, +qty into to_location_id
--   adjustment : qty = COUNTED quantity; delta vs on-hand is posted
-- ---------------------------------------------------------------------
create or replace function public.post_transaction(
  p_type public.txn_type, p_lines jsonb, p_ref text default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_txn uuid;
  l jsonb;
  v_item uuid; v_loc uuid; v_to uuid; v_qty numeric; v_cost numeric; v_delta numeric;
  v_count int := 0;
begin
  perform public._require_user();
  if p_type not in ('receipt','sale','issue','transfer','adjustment') then
    raise exception 'Unsupported transaction type %', p_type;
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'At least one line is required';
  end if;

  perform pg_advisory_xact_lock(hashtext('inventory_stock'));
  v_txn := public._new_txn(p_type, p_ref, p_note);

  for l in select * from jsonb_array_elements(p_lines) loop
    v_item := (l->>'item_id')::uuid;
    v_loc  := (l->>'location_id')::uuid;
    v_to   := nullif(l->>'to_location_id','')::uuid;
    v_qty  := (l->>'qty')::numeric;
    v_cost := coalesce(nullif(l->>'unit_cost','')::numeric,
                       (select unit_cost from public.items where id = v_item), 0);
    if v_item is null or v_loc is null or v_qty is null then
      raise exception 'Each line needs item, location and quantity';
    end if;

    if p_type = 'adjustment' then
      if v_qty < 0 then raise exception 'Counted quantity cannot be negative'; end if;
      v_delta := v_qty - public.on_hand(v_item, v_loc);
      if v_delta <> 0 then
        insert into public.stock_moves(transaction_id,item_id,location_id,qty,unit_cost)
        values (v_txn, v_item, v_loc, v_delta, v_cost);
        v_count := v_count + 1;
      end if;
      continue;
    end if;

    if v_qty <= 0 then raise exception 'Quantity must be greater than zero'; end if;

    if p_type = 'receipt' then
      insert into public.stock_moves(transaction_id,item_id,location_id,qty,unit_cost)
      values (v_txn, v_item, v_loc, v_qty, v_cost);
      -- keep latest purchase cost on the item when given
      if nullif(l->>'unit_cost','') is not null then
        update public.items set unit_cost = v_cost where id = v_item;
      end if;
    elsif p_type in ('sale','issue') then
      insert into public.stock_moves(transaction_id,item_id,location_id,qty,unit_cost)
      values (v_txn, v_item, v_loc, -v_qty, v_cost);
    elsif p_type = 'transfer' then
      if v_to is null or v_to = v_loc then
        raise exception 'Transfer needs a different destination location';
      end if;
      insert into public.stock_moves(transaction_id,item_id,location_id,qty,unit_cost)
      values (v_txn, v_item, v_loc, -v_qty, v_cost), (v_txn, v_item, v_to, v_qty, v_cost);
    end if;
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Nothing to post (counted quantities already match on-hand stock)';
  end if;

  perform public._assert_non_negative(v_txn);
  return v_txn;
end $$;

-- ---------------------------------------------------------------------
-- run_stage: process p_input_qty units through a stage.
--   * consumes p_input_qty of previous stage's output item from previous
--     stage's bucket (if there is a previous stage with an output item)
--   * consumes BOM inputs (qty_per_unit * p_input_qty, or overrides with
--     actual consumption) from p_source_location (raw material store)
--   * produces p_output_qty of this stage's output item into this stage's
--     bucket. input - output = rejected / scrap units.
-- p_overrides: [{item_id, qty}] actual consumption per input item.
-- ---------------------------------------------------------------------
create or replace function public.run_stage(
  p_stage_id uuid, p_input_qty numeric, p_output_qty numeric,
  p_source_location uuid, p_overrides jsonb default null,
  p_ref text default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  st public.stages%rowtype;
  prev public.stages%rowtype;
  v_txn uuid;
  r record;
  v_qty numeric;
  v_cost numeric := 0;
  v_unit_cost numeric;
begin
  perform public._require_user();
  select * into st from public.stages where id = p_stage_id;
  if not found then raise exception 'Stage not found'; end if;
  if p_input_qty is null or p_input_qty <= 0 then
    raise exception 'Input quantity must be greater than zero';
  end if;
  if p_output_qty is null or p_output_qty < 0 or p_output_qty > p_input_qty then
    raise exception 'Output quantity must be between 0 and input quantity';
  end if;

  perform pg_advisory_xact_lock(hashtext('inventory_stock'));
  v_txn := public._new_txn('production', p_ref, p_note, st.system_id, st.id, p_input_qty, p_output_qty);

  -- previous stage WIP
  select * into prev from public.stages
   where system_id = st.system_id and (seq < st.seq or (seq = st.seq and created_at < st.created_at))
   order by seq desc, created_at desc limit 1;
  if found and prev.output_item_id is not null then
    select unit_cost into v_unit_cost from public.items where id = prev.output_item_id;
    insert into public.stock_moves(transaction_id,item_id,location_id,qty,unit_cost,role)
    values (v_txn, prev.output_item_id, prev.location_id, -p_input_qty, coalesce(v_unit_cost,0), 'wip_in');
    v_cost := v_cost + p_input_qty * coalesce(v_unit_cost,0);
  end if;

  -- BOM inputs
  for r in
    select si.item_id, si.qty_per_unit, i.unit_cost
    from public.stage_inputs si join public.items i on i.id = si.item_id
    where si.stage_id = st.id
  loop
    v_qty := null;
    if p_overrides is not null then
      select nullif(o->>'qty','')::numeric into v_qty
      from jsonb_array_elements(p_overrides) o
      where (o->>'item_id')::uuid = r.item_id limit 1;
    end if;
    v_qty := coalesce(v_qty, r.qty_per_unit * p_input_qty);
    if v_qty < 0 then raise exception 'Consumption cannot be negative'; end if;
    if v_qty > 0 then
      if p_source_location is null then
        raise exception 'Select the raw material location to consume from';
      end if;
      insert into public.stock_moves(transaction_id,item_id,location_id,qty,unit_cost,role)
      values (v_txn, r.item_id, p_source_location, -v_qty, r.unit_cost, 'consume');
      v_cost := v_cost + v_qty * r.unit_cost;
    end if;
  end loop;

  -- output
  if st.output_item_id is not null and p_output_qty > 0 then
    insert into public.stock_moves(transaction_id,item_id,location_id,qty,unit_cost,role)
    values (v_txn, st.output_item_id, st.location_id, p_output_qty,
            round(v_cost / p_output_qty, 4), 'output');
  end if;

  if not exists (select 1 from public.stock_moves where transaction_id = v_txn) then
    raise exception 'This stage has no output item, no inputs and no previous stage — nothing to record';
  end if;

  perform public._assert_non_negative(v_txn);
  return v_txn;
end $$;

-- ---------------------------------------------------------------------
-- reverse_transaction: post exact opposite moves (ledger stays immutable)
-- ---------------------------------------------------------------------
create or replace function public.reverse_transaction(p_txn uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  t public.transactions%rowtype;
  v_new uuid;
begin
  perform public._require_user();
  select * into t from public.transactions where id = p_txn for update;
  if not found then raise exception 'Transaction not found'; end if;
  if t.type = 'reversal' then raise exception 'A reversal cannot be reversed'; end if;
  if t.reversed_by is not null then raise exception 'Transaction already reversed'; end if;

  perform pg_advisory_xact_lock(hashtext('inventory_stock'));
  v_new := public._new_txn('reversal', 'REV #' || t.number, coalesce(p_note, 'Reversal of #' || t.number),
                           t.system_id, t.stage_id);
  update public.transactions set reverses = p_txn where id = v_new;
  insert into public.stock_moves(transaction_id,item_id,location_id,qty,unit_cost,role)
    select v_new, item_id, location_id, -qty, unit_cost, role
    from public.stock_moves where transaction_id = p_txn;
  update public.transactions set reversed_by = v_new where id = p_txn;

  perform public._assert_non_negative(v_new);
  return v_new;
end $$;

-- =====================================================================
-- Row level security: any signed-in user of the company may read and
-- manage master data. Ledger tables are read-only to clients; writes
-- happen only via the SECURITY DEFINER functions above.
-- =====================================================================
alter table public.app_settings enable row level security;
alter table public.items        enable row level security;
alter table public.systems      enable row level security;
alter table public.locations    enable row level security;
alter table public.stages       enable row level security;
alter table public.stage_inputs enable row level security;
alter table public.transactions enable row level security;
alter table public.stock_moves  enable row level security;

do $$
declare t text;
begin
  foreach t in array array['items','systems','locations','stages','stage_inputs'] loop
    execute format('drop policy if exists %1$s_all on public.%1$s', t);
    execute format('create policy %1$s_all on public.%1$s for all to authenticated using (true) with check (true)', t);
  end loop;
  foreach t in array array['transactions','stock_moves','app_settings'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (true)', t);
  end loop;
end $$;

drop policy if exists app_settings_update on public.app_settings;
create policy app_settings_update on public.app_settings for update to authenticated using (true) with check (true);

revoke all on function public.post_transaction(public.txn_type, jsonb, text, text) from public, anon;
revoke all on function public.run_stage(uuid, numeric, numeric, uuid, jsonb, text, text) from public, anon;
revoke all on function public.reverse_transaction(uuid, text) from public, anon;
revoke all on function public._new_txn(public.txn_type, text, text, uuid, uuid, numeric, numeric) from public, anon, authenticated;
revoke all on function public._assert_non_negative(uuid) from public, anon, authenticated;
grant execute on function public.post_transaction(public.txn_type, jsonb, text, text) to authenticated;
grant execute on function public.run_stage(uuid, numeric, numeric, uuid, jsonb, text, text) to authenticated;
grant execute on function public.reverse_transaction(uuid, text) to authenticated;
grant execute on function public.on_hand(uuid, uuid) to authenticated;
revoke all on function public.on_hand(uuid, uuid) from public, anon;
revoke all on function public._require_user() from public, anon;
grant execute on function public._require_user() to authenticated;
