"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { errMsg } from "@/lib/format";
import type { ActionState } from "@/lib/types";

const role = (v: FormDataEntryValue | null) => (v === "admin" ? "admin" : "staff");

export async function createUser(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    await requireAdmin();
    const email = String(fd.get("email") ?? "").trim().toLowerCase();
    const password = String(fd.get("password") ?? "");
    if (!email || password.length < 8) return { error: "Enter an email and a password of at least 8 characters." };
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) return { error: error.message };
    const { error: mErr } = await admin
      .from("members")
      .insert({ user_id: data.user.id, email, role: role(fd.get("role")) });
    if (mErr) {
      await admin.auth.admin.deleteUser(data.user.id);
      return { error: errMsg(mErr) };
    }
    revalidatePath("/users");
    return { ok: `Login created for ${email}. Share the password with them securely.` };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function updateMember(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const me = await requireAdmin();
    const userId = String(fd.get("user_id"));
    const newRole = role(fd.get("role"));
    const active = fd.get("active") === "on";
    if (userId === me.user_id && (newRole !== "admin" || !active))
      return { error: "You cannot demote or deactivate your own account." };
    const admin = createAdminClient();
    const { error } = await admin.from("members").update({ role: newRole, active }).eq("user_id", userId);
    if (error) return { error: errMsg(error) };
    const password = String(fd.get("password") ?? "");
    if (password) {
      if (password.length < 8) return { error: "New password must be at least 8 characters." };
      const { error: pErr } = await admin.auth.admin.updateUserById(userId, { password });
      if (pErr) return { error: pErr.message };
    }
    revalidatePath("/users");
    return { ok: password ? "Saved and password reset." : "Saved." };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function deleteUser(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const me = await requireAdmin();
    const userId = String(fd.get("user_id"));
    if (userId === me.user_id) return { error: "You cannot delete your own account." };
    const { error } = await createAdminClient().auth.admin.deleteUser(userId);
    if (error) return { error: error.message };
    revalidatePath("/users");
    return { ok: "User deleted." };
  } catch (e) {
    return { error: errMsg(e) };
  }
}
