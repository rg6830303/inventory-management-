"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { errMsg } from "@/lib/format";
import type { ActionState } from "@/lib/types";

export async function postTransaction(_: ActionState, fd: FormData): Promise<ActionState> {
  const type = String(fd.get("type") ?? "");
  let lines: unknown[] = [];
  try {
    lines = JSON.parse(String(fd.get("lines") ?? "[]"));
  } catch {
    return { error: "Invalid lines." };
  }
  if (!Array.isArray(lines) || lines.length === 0) return { error: "Add at least one line." };
  const sb = await createClient();
  const { data, error } = await sb.rpc("post_transaction", {
    p_type: type,
    p_lines: lines,
    p_ref: String(fd.get("ref") ?? "") || null,
    p_note: String(fd.get("note") ?? "") || null,
  });
  if (error) return { error: errMsg(error) };
  revalidatePath("/", "layout");
  if (fd.get("_another")) return { ok: "Posted. Ready for the next entry." };
  redirect(`/transactions/${data}`);
}

export async function reverseTransaction(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = String(fd.get("id"));
  const sb = await createClient();
  const { data, error } = await sb.rpc("reverse_transaction", {
    p_txn: id,
    p_note: String(fd.get("note") ?? "") || null,
  });
  if (error) return { error: errMsg(error) };
  revalidatePath("/", "layout");
  redirect(`/transactions/${data}`);
}
