"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { errMsg } from "@/lib/format";
import type { ActionState } from "@/lib/types";

function parseItem(fd: FormData) {
  const n = (k: string) => {
    const v = Number(fd.get(k) ?? 0);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  };
  return {
    sku: String(fd.get("sku") ?? "").trim().toUpperCase(),
    name: String(fd.get("name") ?? "").trim(),
    category: String(fd.get("category") ?? "raw"),
    uom: String(fd.get("uom") ?? "pcs").trim() || "pcs",
    reorder_level: n("reorder_level"),
    unit_cost: n("unit_cost"),
    sale_price: n("sale_price"),
    description: String(fd.get("description") ?? "").trim() || null,
    active: fd.get("active") !== null ? fd.get("active") === "on" : true,
  };
}

export async function createItem(_: ActionState, fd: FormData): Promise<ActionState> {
  const item = parseItem(fd);
  if (!item.sku || !item.name) return { error: "SKU and name are required." };
  const sb = await createClient();
  const { data, error } = await sb.from("items").insert(item).select("id").single();
  if (error) return { error: errMsg(error) };
  revalidatePath("/items");
  if (fd.get("_stay")) return { ok: `Item ${item.sku} created.` };
  redirect(`/items/${data.id}`);
}

export async function updateItem(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = String(fd.get("id"));
  const item = parseItem(fd);
  item.active = fd.get("active") === "on";
  if (!item.sku || !item.name) return { error: "SKU and name are required." };
  const sb = await createClient();
  const { error } = await sb.from("items").update(item).eq("id", id);
  if (error) return { error: errMsg(error) };
  revalidatePath("/items");
  revalidatePath(`/items/${id}`);
  return { ok: "Saved." };
}

export async function deleteItem(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = String(fd.get("id"));
  const sb = await createClient();
  const { error } = await sb.from("items").delete().eq("id", id);
  if (error) return { error: errMsg(error) };
  revalidatePath("/items");
  redirect("/items");
}
