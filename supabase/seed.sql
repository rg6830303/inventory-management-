-- =====================================================================
-- Demo data: "Banyan Underwear" manufacturing system
-- Raw Material Store -> WIP (Knitting) -> Colour & Printing ->
-- Cutting & Stitching -> Packaging -> Finished Goods
-- Safe to run once on an empty database (SQL editor or `supabase db reset`).
-- =====================================================================

insert into public.items (sku, name, category, uom, reorder_level, unit_cost, sale_price) values
  ('RM-YARN-30S',  'Cotton yarn 30s',          'raw',        'kg',   200,  280, 320),
  ('RM-DYE-RED',   'Reactive dye (red)',       'consumable', 'kg',   10,   900, 0),
  ('RM-DYE-NAVY',  'Reactive dye (navy)',      'consumable', 'kg',   10,   950, 0),
  ('RM-INK-PLAST', 'Plastisol printing ink',   'consumable', 'kg',   5,    1200, 0),
  ('RM-CHEM-SOFT', 'Fabric softener chemical', 'consumable', 'ltr',  20,   150, 0),
  ('RM-THREAD',    'Sewing thread 40/2',       'raw',        'm',    50000, 0.05, 0),
  ('RM-ELASTIC',   'Elastic tape 25mm',        'raw',        'm',    500,  4, 0),
  ('RM-LABEL',     'Woven neck label',         'raw',        'pcs',  1000, 0.8, 0),
  ('PK-POLYBAG',   'Poly bag (plastic) 10x12', 'packaging',  'pcs',  1000, 1.2, 0),
  ('PK-TAG',       'Price tag + barcode',      'packaging',  'pcs',  1000, 0.5, 0),
  ('PK-CARTON',    'Master carton (50 pcs)',   'packaging',  'pcs',  50,   45, 0),
  ('WIP-BAN-GREY', 'Banyan – grey knitted body','wip',       'pcs',  0,    0, 0),
  ('WIP-BAN-DYED', 'Banyan – dyed/printed body','wip',       'pcs',  0,    0, 0),
  ('WIP-BAN-STCH', 'Banyan – stitched',        'wip',        'pcs',  0,    0, 0),
  ('WIP-BAN-PACK', 'Banyan – packed',          'wip',        'pcs',  0,    0, 0),
  ('FG-BANYAN',    'Banyan Underwear',         'finished',   'pcs',  500,  0, 120)
on conflict (sku) do nothing;

insert into public.systems (name, description)
values ('Banyan Underwear', 'Undergarment line: knitting, dyeing/printing, cutting/stitching, packaging, finished goods')
on conflict (name) do nothing;

insert into public.locations (name, kind, system_id) values
  ('Raw Material Store', 'store', null),
  ('Banyan – WIP (Knitting)', 'stage', (select id from public.systems where name = 'Banyan Underwear')),
  ('Banyan – Colour & Printing', 'stage', (select id from public.systems where name = 'Banyan Underwear')),
  ('Banyan – Cutting & Stitching', 'stage', (select id from public.systems where name = 'Banyan Underwear')),
  ('Banyan – Packaging', 'stage', (select id from public.systems where name = 'Banyan Underwear')),
  ('Finished Goods', 'finished', null)
on conflict (name) do nothing;

with s as (select id from public.systems where name = 'Banyan Underwear')
insert into public.stages (system_id, seq, name, description, output_item_id, location_id)
select s.id, v.seq, v.name, v.descr,
       (select id from public.items where sku = v.sku),
       (select id from public.locations where name = v.loc)
from s, (values
  (1, 'WIP (Knitting)',      'Yarn knitted into grey body fabric',          'WIP-BAN-GREY', 'Banyan – WIP (Knitting)'),
  (2, 'Colour & Printing',   'Dyeing, printing and softening',              'WIP-BAN-DYED', 'Banyan – Colour & Printing'),
  (3, 'Cutting & Stitching', 'Cut panels, stitch, attach elastic and label','WIP-BAN-STCH', 'Banyan – Cutting & Stitching'),
  (4, 'Packaging',           'Fold, tag and poly-bag each piece',           'WIP-BAN-PACK', 'Banyan – Packaging'),
  (5, 'Finished Goods (QC)', 'Final QC and move to finished goods store',   'FG-BANYAN',    'Finished Goods')
) as v(seq, name, descr, sku, loc)
where not exists (select 1 from public.stages st where st.system_id = s.id);

insert into public.stage_inputs (stage_id, item_id, qty_per_unit)
select st.id, i.id, v.qty
from (values
  ('WIP (Knitting)',      'RM-YARN-30S',  0.12),
  ('Colour & Printing',   'RM-DYE-NAVY',  0.004),
  ('Colour & Printing',   'RM-INK-PLAST', 0.002),
  ('Colour & Printing',   'RM-CHEM-SOFT', 0.01),
  ('Cutting & Stitching', 'RM-THREAD',    18),
  ('Cutting & Stitching', 'RM-ELASTIC',   0.75),
  ('Cutting & Stitching', 'RM-LABEL',     1),
  ('Packaging',           'PK-POLYBAG',   1),
  ('Packaging',           'PK-TAG',       1),
  ('Packaging',           'PK-CARTON',    0.02)
) as v(stage, sku, qty)
join public.stages st on st.name = v.stage
join public.systems sy on sy.id = st.system_id and sy.name = 'Banyan Underwear'
join public.items i on i.sku = v.sku
on conflict (stage_id, item_id) do nothing;

-- opening balances in the raw material store
do $$
declare v_txn uuid; v_loc uuid;
begin
  if exists (select 1 from public.transactions where ref = 'OPENING') then return; end if;
  select id into v_loc from public.locations where name = 'Raw Material Store';
  insert into public.transactions(type, ref, note) values ('receipt', 'OPENING', 'Opening balance (demo data)')
  returning id into v_txn;
  insert into public.stock_moves(transaction_id, item_id, location_id, qty, unit_cost)
  select v_txn, i.id, v_loc, v.qty, i.unit_cost
  from (values
    ('RM-YARN-30S', 1500), ('RM-DYE-RED', 40), ('RM-DYE-NAVY', 60), ('RM-INK-PLAST', 25),
    ('RM-CHEM-SOFT', 150), ('RM-THREAD', 250000), ('RM-ELASTIC', 8000), ('RM-LABEL', 12000),
    ('PK-POLYBAG', 9000), ('PK-TAG', 9000), ('PK-CARTON', 200)
  ) as v(sku, qty)
  join public.items i on i.sku = v.sku;
end $$;
