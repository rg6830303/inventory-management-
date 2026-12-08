import "server-only";
import { createClient } from "@/lib/supabase/server";
import { num } from "@/lib/format";
import type {
  Item,
  ItemStock,
  Location,
  Stage,
  StageInput,
  StockLevel,
  System,
} from "@/lib/types";

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return (res.data ?? []) as T;
}

export async function getItems(): Promise<ItemStock[]> {
  const sb = await createClient();
  const rows = check(await sb.from("item_stock").select("*").order("category").order("name"));
  return (rows as ItemStock[]).map((r) => ({
    ...r,
    reorder_level: num(r.reorder_level),
    unit_cost: num(r.unit_cost),
    sale_price: num(r.sale_price),
    total_qty: num(r.total_qty),
    stock_value: num(r.stock_value),
  }));
}

export async function getItem(id: string): Promise<Item | null> {
  const sb = await createClient();
  const { data } = await sb.from("items").select("*").eq("id", id).maybeSingle();
  return (data as Item) ?? null;
}

export async function getLocations(): Promise<Location[]> {
  const sb = await createClient();
  return check(await sb.from("locations").select("*").order("kind").order("name")) as Location[];
}

export async function getStockLevels(): Promise<StockLevel[]> {
  const sb = await createClient();
  const rows = check(await sb.from("stock_levels").select("*")) as StockLevel[];
  return rows.map((r) => ({ ...r, qty: num(r.qty) }));
}

export async function getSystems(): Promise<System[]> {
  const sb = await createClient();
  return check(await sb.from("systems").select("*").order("name")) as System[];
}

export async function getSystemFull(id: string) {
  const sb = await createClient();
  const { data: system } = await sb.from("systems").select("*").eq("id", id).maybeSingle();
  if (!system) return null;
  const stages = check(
    await sb.from("stages").select("*").eq("system_id", id).order("seq").order("created_at"),
  ) as Stage[];
  const stageIds = stages.map((s) => s.id);
  const inputs = stageIds.length
    ? (check(await sb.from("stage_inputs").select("*").in("stage_id", stageIds)) as StageInput[])
    : [];
  return {
    system: system as System,
    stages,
    inputs: inputs.map((i) => ({ ...i, qty_per_unit: num(i.qty_per_unit) })),
  };
}

export async function getAllStages(): Promise<Stage[]> {
  const sb = await createClient();
  return check(await sb.from("stages").select("*").order("seq")) as Stage[];
}

/** qty lookup: map[item_id][location_id] = qty */
export function levelMap(levels: StockLevel[]) {
  const m = new Map<string, Map<string, number>>();
  for (const l of levels) {
    if (!m.has(l.item_id)) m.set(l.item_id, new Map());
    m.get(l.item_id)!.set(l.location_id, l.qty);
  }
  return {
    get: (item: string, loc: string) => m.get(item)?.get(loc) ?? 0,
    total: (item: string) => {
      let t = 0;
      m.get(item)?.forEach((v) => (t += v));
      return t;
    },
    raw: m,
  };
}

export async function getSettings() {
  const sb = await createClient();
  const { data } = await sb.from("app_settings").select("*").maybeSingle();
  return (data as { company_name: string; allow_negative_stock: boolean } | null) ?? {
    company_name: "Inventory",
    allow_negative_stock: false,
  };
}
