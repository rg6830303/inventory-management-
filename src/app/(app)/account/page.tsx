import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Field, PageHeader } from "@/components/ui";
import { getSessionMember } from "@/lib/auth";
import { changePassword } from "./actions";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage() {
  const { member } = await getSessionMember();
  return (
    <>
      <PageHeader title="My account" subtitle={`${member?.email} · ${member?.role}`} />
      <Card title="Change password" className="max-w-md">
        <ActionForm action={changePassword} resetOnSuccess>
          <Field label="New password">
            <input className="input" name="password" type="password" minLength={8} required autoComplete="new-password" />
          </Field>
          <Field label="Confirm new password">
            <input className="input" name="confirm" type="password" minLength={8} required autoComplete="new-password" />
          </Field>
          <SubmitButton>Change password</SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
