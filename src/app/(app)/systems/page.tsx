import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Empty, Field, PageHeader } from "@/components/ui";
import { getAllStages, getItems, getStockLevels, getSystems, levelMap } from "@/lib/data";
import { fmtQty } from "@/lib/format";
import { createSystem } from "./actions";

export const metadata: Metadata = { title: "Manufacturing systems" };

export default async function SystemsPage() {
  const [systems, stages, levels, items] = await Promise.all([
    getSystems(),
    getAllStages(),
    getStockLevels(),
    getItems(),
  ]);
  const lm = levelMap(levels);
  const uom = Object.fromEntries(items.map((i) => [i.id, i.uom]));

  return (
    <>
      <PageHeader
        title="Manufacturing systems"
        subtitle="Each system is a production line made of ordered processes (buckets). Raw goods are consumed at each step."
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {systems.length === 0 && <Empty>No systems yet. Create your first one →</Empty>}
          {systems.map((s) => {
            const st = stages.filter((x) => x.system_id === s.id);
            return (
              <Link key={s.id} href={`/systems/${s.id}`} className="card block p-4 transition hover:border-indigo-300">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-lg font-semibold">{s.name}</h2>
                  <span className="text-xs text-slate-500">{st.length} processes</span>
                </div>
                {s.description && <p className="text-sm text-slate-500">{s.description}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {st.map((x, i) => (
                    <div key={x.id} className="flex items-center gap-1.5">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
                        <div className="font-medium text-slate-700">{x.name}</div>
                        <div className="text-slate-500 tabular-nums">
                          {x.output_item_id
                            ? `${fmtQty(lm.get(x.output_item_id, x.location_id))} ${uom[x.output_item_id] ?? ""}`
                            : "—"}
                        </div>
                      </div>
                      {i < st.length - 1 && <span className="text-slate-300">→</span>}
                    </div>
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
        <Card title="New manufacturing system">
          <ActionForm action={createSystem}>
            <Field label="Name">
              <input className="input" name="name" required placeholder="e.g. Banyan Underwear" />
            </Field>
            <Field label="Description">
              <textarea className="input" name="description" rows={3} />
            </Field>
            <SubmitButton>Create & add processes</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
