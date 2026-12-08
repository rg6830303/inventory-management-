"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { errMsg } from "@/lib/format";
import type { ActionState } from "@/lib/types";

type SB = Awaited<ReturnType<typeof createClient>>;

export async function createSystem(_: ActionState, fd: FormData): Promise<ActionState> {
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return { error: "Name is required." };
  const sb = await createClient();
  const { data, error } = await sb
    .from("systems")
    .insert({ name, description: String(fd.get("description") ?? "").trim() || null })
    .select("id")
    .single();
  if (error) return { error: errMsg(error) };
  revalidatePath("/systems");
  redirect(`/systems/${data.id}`);
}

export async function updateSystem(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = String(fd.get("id"));
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return { error: "Name is required." };
  const sb = await createClient();
  const { error } = await sb
    .from("systems")
    .update({ name, description: String(fd.get("description") ?? "").trim() || null })
    .eq("id", id);
  if (error) return { error: errMsg(error) };
  revalidatePath(`/systems/${id}`);
  revalidatePath("/systems");
  return { ok: "Saved." };
}

export async function deleteSystem(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = String(fd.get("id"));
  const sb = await createClient();
  const { error } = await sb.from("systems").delete().eq("id", id);
  if (error) return { error: errMsg(error) };
  revalidatePath("/systems");
  redirect("/systems");
}

function slug(s: string) {
  return s
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
}

async function uniqueLocation(sb: SB, base: string, systemId: string) {
  for (let i = 0; i < 20; i++) {
    const name = i === 0 ? base : `${base} (${i + 1})`;
    const { data, error } = await sb
      .from("locations")
      .insert({ name, kind: "stage", system_id: systemId })
      .select("id")
      .single();
    if (!error) return data.id as string;
    if (error.code !== "23505") throw new Error(errMsg(error));
  }
  throw new Error("Could not create a unique bucket name");
}

async function createOutputItem(sb: SB, name: string, category: string, uom: string) {
  for (let i = 0; i < 20; i++) {
    const sku = `${category === "finished" ? "FG" : "WIP"}-${slug(name)}${i ? "-" + (i + 1) : ""}`;
    const { data, error } = await sb
      .from("items")
      .insert({ sku, name, category, uom: uom || "pcs" })
      .select("id")
      .single();
    if (!error) return data.id as string;
    if (error.code !== "23505") throw new Error(errMsg(error));
  }
  throw new Error("Could not create a unique SKU for the output item");
}

export async function saveStage(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const id = String(fd.get("id") ?? "");
  const systemId = String(fd.get("system_id"));
  const name = String(fd.get("name") ?? "").trim();
  const seq = Math.trunc(Number(fd.get("seq") ?? 1)) || 1;
  if (!name) return { error: "Stage name is required." };

  let inputs: { item_id: string; qty_per_unit: number; note?: string }[] = [];
  try {
    inputs = JSON.parse(String(fd.get("inputs") ?? "[]"));
  } catch {
    return { error: "Invalid inputs." };
  }
  inputs = inputs.filter((i) => i.item_id && Number(i.qty_per_unit) > 0);
  const ids = inputs.map((i) => i.item_id);
  if (new Set(ids).size !== ids.length) return { error: "Each raw item can be listed only once per stage." };

  try {
    const { data: system } = await sb.from("systems").select("name").eq("id", systemId).single();
    if (!system) return { error: "System not found." };

    // output item
    const outputMode = String(fd.get("output_mode") ?? "none");
    let outputItemId: string | null = null;
    if (outputMode === "existing") {
      outputItemId = String(fd.get("output_item_id") ?? "") || null;
      if (!outputItemId) return { error: "Select the output item." };
    } else if (outputMode === "new") {
      const outName = String(fd.get("new_output_name") ?? "").trim() || `${system.name} – ${name}`;
      outputItemId = await createOutputItem(
        sb,
        outName,
        String(fd.get("new_output_category") ?? "wip"),
        String(fd.get("new_output_uom") ?? "pcs"),
      );
    }

    // bucket location
    const locMode = String(fd.get("location_mode") ?? "new");
    let locationId: string;
    if (locMode === "existing") {
      locationId = String(fd.get("location_id") ?? "");
      if (!locationId) return { error: "Select the bucket location." };
    } else {
      locationId = await uniqueLocation(sb, `${system.name} – ${name}`, systemId);
    }

    const row = {
      system_id: systemId,
      name,
      seq,
      description: String(fd.get("description") ?? "").trim() || null,
      output_item_id: outputItemId,
      location_id: locationId,
    };
    let stageId = id;
    if (id) {
      const { error } = await sb.from("stages").update(row).eq("id", id);
      if (error) return { error: errMsg(error) };
    } else {
      const { data, error } = await sb.from("stages").insert(row).select("id").single();
      if (error) return { error: errMsg(error) };
      stageId = data.id;
    }

    // replace BOM
    const { error: delErr } = await sb.from("stage_inputs").delete().eq("stage_id", stageId);
    if (delErr) return { error: errMsg(delErr) };
    if (inputs.length) {
      const { error } = await sb.from("stage_inputs").insert(
        inputs.map((i) => ({
          stage_id: stageId,
          item_id: i.item_id,
          qty_per_unit: Number(i.qty_per_unit),
          note: i.note || null,
        })),
      );
      if (error) return { error: errMsg(error) };
    }
  } catch (e) {
    return { error: errMsg(e) };
  }

  revalidatePath(`/systems/${systemId}`);
  revalidatePath("/systems");
  revalidatePath("/locations");
  revalidatePath("/items");
  return { ok: id ? `Stage "${name}" saved.` : `Stage "${name}" added.` };
}

export async function deleteStage(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = String(fd.get("id"));
  const systemId = String(fd.get("system_id"));
  const sb = await createClient();
  const { error } = await sb.from("stages").delete().eq("id", id);
  if (error) return { error: errMsg(error) };
  revalidatePath(`/systems/${systemId}`);
  return { ok: "Stage removed. Its bucket location and stock were kept." };
}

export async function runStage(_: ActionState, fd: FormData): Promise<ActionState> {
  const stageId = String(fd.get("stage_id") ?? "");
  const systemId = String(fd.get("system_id") ?? "");
  const inputQty = Number(fd.get("input_qty"));
  const outputRaw = String(fd.get("output_qty") ?? "").trim();
  const outputQty = outputRaw === "" ? inputQty : Number(outputRaw);
  const source = String(fd.get("source_location") ?? "") || null;
  let overrides: { item_id: string; qty: number }[] | null = null;
  try {
    const o = JSON.parse(String(fd.get("overrides") ?? "null"));
    overrides = Array.isArray(o) && o.length ? o : null;
  } catch {
    overrides = null;
  }
  if (!stageId) return { error: "Select a stage." };
  if (!(inputQty > 0)) return { error: "Quantity must be greater than zero." };

  const sb = await createClient();
  const { data, error } = await sb.rpc("run_stage", {
    p_stage_id: stageId,
    p_input_qty: inputQty,
    p_output_qty: outputQty,
    p_source_location: source,
    p_overrides: overrides,
    p_ref: String(fd.get("ref") ?? "") || null,
    p_note: String(fd.get("note") ?? "") || null,
  });
  if (error) return { error: errMsg(error) };
  revalidatePath(`/systems/${systemId}`);
  revalidatePath("/", "layout");
  return { ok: `Production run recorded (transaction ${String(data).slice(0, 8)}).` };
}
