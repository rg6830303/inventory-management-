import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Field, PageHeader } from "@/components/ui";
import { getSettings } from "@/lib/data";
import { saveSettings } from "../locations/actions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Settings" />
      <Card className="max-w-xl">
        <ActionForm action={saveSettings}>
          <Field label="Company name">
            <input className="input" name="company_name" defaultValue={s.company_name} />
          </Field>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="allow_negative_stock" defaultChecked={s.allow_negative_stock} className="mt-1" />
            <span>
              <b>Allow negative stock</b>
              <span className="block text-slate-500">
                Off (recommended): sales, transfers and production runs are rejected when a bucket does not have
                enough stock. Turn on only while entering backdated data.
              </span>
            </span>
          </label>
          <SubmitButton>Save settings</SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
