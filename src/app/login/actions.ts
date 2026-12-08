"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

function safeNext(v: FormDataEntryValue | null) {
  const s = typeof v === "string" ? v : "/";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

export async function signIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = String(fd.get("email") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "Email and password are required." };
  const sb = await createClient();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message };
  redirect(safeNext(fd.get("next")));
}

export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  if (process.env.NEXT_PUBLIC_ALLOW_SIGNUP === "false")
    return { error: "Sign-up is disabled. Ask an administrator to invite you." };
  const email = String(fd.get("email") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  if (!email || password.length < 8)
    return { error: "Enter an email and a password of at least 8 characters." };
  const sb = await createClient();
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) return { error: error.message };
  if (data.session) redirect("/");
  return { ok: "Account created. Check your email to confirm, then sign in." };
}
