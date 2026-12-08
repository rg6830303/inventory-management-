import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface Member {
  user_id: string;
  email: string;
  role: "admin" | "staff";
  active: boolean;
}

export const getSessionMember = cache(async () => {
  const sb = await createClient();
  const { data } = await sb.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return { userId: null, email: null, member: null as Member | null };
  const { data: m } = await sb
    .from("members")
    .select("user_id, email, role, active")
    .eq("user_id", claims.sub)
    .maybeSingle();
  return {
    userId: claims.sub as string,
    email: (claims.email as string) ?? null,
    member: m && m.active ? (m as Member) : null,
  };
});

export async function requireAdmin(): Promise<Member> {
  const { member } = await getSessionMember();
  if (!member || member.role !== "admin") throw new Error("Only admins can manage users.");
  return member;
}
