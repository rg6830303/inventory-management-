"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { errMsg } from "@/lib/format";
import type { ActionState } from "@/lib/types";
import { getSessionMember } from "@/lib/auth";

export async function saveLocation(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = String(fd.get("id") ?? "");
  const row = {
    name: String(fd.get("name") ?? "").trim(),
    kind: String(fd.get("kind") ?? "store"),
    description: String(fd.get("description") ?? "").trim() || null,
  };
  if (!row.name) return { error: "Name is required." };
  const sb = await createClient();
  const { error } = id
    ? await sb.from("locations").update(row).eq("id", id)
    : await sb.from("locations").insert(row);
  if (error) return { error: errMsg(error) };
  revalidatePath("/locations");
  revalidatePath("/stock");
  return { ok: id ? "Location updated." : `Location "${row.name}" created.` };
}

export async function deleteLocation(_: ActionState, fd: FormData): Promise<ActionState> {
  const sb = await createClient();
  const { error } = await sb.from("locations").delete().eq("id", String(fd.get("id")));
  if (error) return { error: errMsg(error) };
  revalidatePath("/locations");
  return { ok: "Location deleted." };
}

export async function saveSettings(_: ActionState, fd: FormData): Promise<ActionState> {
  const { member } = await getSessionMember();
  if (member?.role !== "admin") return { error: "Only admins can change settings." };
  const sb = await createClient();
  const { error } = await sb
    .from("app_settings")
    .update({
      company_name: String(fd.get("company_name") ?? "").trim() || "My Manufacturing Co.",
      allow_negative_stock: fd.get("allow_negative_stock") === "on",
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) return { error: errMsg(error) };
  revalidatePath("/", "layout");
  return { ok: "Settings saved." };
}
