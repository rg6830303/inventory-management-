import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import { getSessionMember, type Member } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createUser, deleteUser, updateMember } from "./actions";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const { member: me } = await getSessionMember();
  if (me?.role !== "admin")
    return (
      <Card>
        <p className="text-sm text-slate-600">Only administrators can manage users.</p>
      </Card>
    );
  const sb = await createClient();
  const { data } = await sb.from("members").select("*").order("created_at");
  const members = (data ?? []) as (Member & { created_at: string })[];

  return (
    <>
      <PageHeader title="Users" subtitle="Logins are invitation-only. Admins create accounts here." />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {members.map((m) => (
            <details key={m.user_id} className="card group">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3">
                <span className="font-medium">{m.email}</span>
                <Badge tone={m.role === "admin" ? "indigo" : "slate"}>{m.role}</Badge>
                {!m.active && <Badge tone="red">inactive</Badge>}
                {m.user_id === me.user_id && <Badge tone="green">you</Badge>}
                <span className="ml-auto text-xs text-indigo-600 group-open:hidden">Edit</span>
              </summary>
              <div className="space-y-3 border-t border-slate-100 p-4">
                <ActionForm action={updateMember}>
                  <input type="hidden" name="user_id" value={m.user_id} />
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Role">
                      <select className="input" name="role" defaultValue={m.role}>
                        <option value="staff">Staff</option>
                        <option value="admin">Admin</option>
                      </select>
                    </Field>
                    <Field label="Reset password" hint="Leave blank to keep">
                      <input className="input" name="password" type="text" minLength={8} autoComplete="off" />
                    </Field>
                    <label className="flex items-center gap-2 pt-6 text-sm">
                      <input type="checkbox" name="active" defaultChecked={m.active} /> Active
                    </label>
                  </div>
                  <SubmitButton className="btn-secondary btn-sm">Save</SubmitButton>
                </ActionForm>
                {m.user_id !== me.user_id && (
                  <ActionForm action={deleteUser}>
                    <input type="hidden" name="user_id" value={m.user_id} />
                    <SubmitButton className="btn-danger btn-sm" confirm={`Delete login for ${m.email}?`}>
                      Delete user
                    </SubmitButton>
                  </ActionForm>
                )}
              </div>
            </details>
          ))}
        </div>
        <Card title="Create login">
          <ActionForm action={createUser} resetOnSuccess>
            <Field label="Email">
              <input className="input" name="email" type="email" required autoComplete="off" />
            </Field>
            <Field label="Temporary password" hint="Min 8 characters. They can change it under My account.">
              <input className="input" name="password" type="text" required minLength={8} autoComplete="off" />
            </Field>
            <Field label="Role" hint="Admins can manage users and settings">
              <select className="input" name="role" defaultValue="staff">
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>
            </Field>
            <SubmitButton>Create login</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
