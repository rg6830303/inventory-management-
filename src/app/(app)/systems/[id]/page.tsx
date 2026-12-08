import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Planner, type PlanLine } from "@/components/systems/planner";
import { StageEditor } from "@/components/systems/stage-editor";
import { Card, Empty, Field, PageHeader } from "@/components/ui";
import { getItems, getLocations, getStockLevels, getSystemFull, levelMap } from "@/lib/data";
import { fmtQty } from "@/lib/format";
import { deleteStage, deleteSystem, updateSystem } from "../actions";

export default async function SystemPage({ params }: PageProps<"/systems/[id]">) {
  const { id } = await params;
  const [full, items, locations, levels] = await Promise.all([
    getSystemFull(id),
    getItems(),
    getLocations(),
    getStockLevels(),
  ]);
  if (!full) notFound();
  const { system, stages, inputs } = full;
  const lm = levelMap(levels);
  const item = Object.fromEntries(items.map((i) => [i.id, i]));
  const loc = Object.fromEntries(locations.map((l) => [l.id, l]));
  const stores = locations.filter((l) => l.kind !== "stage");
  const storeTotal = (itemId: string) => stores.reduce((s, l) => s + lm.get(itemId, l.id), 0);

  const itemOpts = items
    .filter((i) => i.active)
    .map((i) => ({ id: i.id, name: i.name, sku: i.sku, uom: i.uom, category: i.category }));
  const locOpts = locations.map((l) => ({ id: l.id, name: l.name }));

  // planner: aggregate per-unit material needs across all stages
  const planMap = new Map<string, PlanLine>();
  for (const s of stages) {
    for (const inp of inputs.filter((x) => x.stage_id === s.id)) {
      const it = item[inp.item_id];
      if (!it) continue;
      const cur = planMap.get(inp.item_id) ?? {
        item_id: it.id,
        name: it.name,
        sku: it.sku,
        uom: it.uom,
        per_unit: 0,
        available: storeTotal(it.id),
        stages: [],
      };
      cur.per_unit += inp.qty_per_unit;
      cur.stages.push(s.name);
      planMap.set(inp.item_id, cur);
    }
  }
  const last = stages[stages.length - 1];
  const finishedName = last?.output_item_id ? item[last.output_item_id]?.name : system.name;

  return (
    <>
      <PageHeader
        title={system.name}
        subtitle={system.description ?? "Manufacturing system"}
        actions={
          stages.length > 0 && (
            <Link href={`/systems/${id}/run`} className="btn-primary">
              ▶ Record production run
            </Link>
          )
        }
      />

      {/* pipeline */}
      <Card title="Process flow & bucket stock" className="mb-6">
        {stages.length === 0 ? (
          <Empty>Add the first process below (e.g. WIP, Colour & Printing, Cutting & Stitching, Packaging…).</Empty>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2">
            <div className="w-48 shrink-0 rounded-xl border border-sky-200 bg-sky-50 p-3">
              <div className="text-xs font-semibold text-sky-700 uppercase">Raw material stores</div>
              <ul className="mt-2 space-y-1 text-xs">
                {[...planMap.values()].slice(0, 8).map((p) => (
                  <li key={p.item_id} className="flex justify-between gap-2">
                    <span className="truncate">{p.name}</span>
                    <span className="tabular-nums text-slate-600">{fmtQty(p.available)}</span>
                  </li>
                ))}
                {planMap.size > 8 && <li className="text-slate-500">+{planMap.size - 8} more</li>}
              </ul>
            </div>
            {stages.map((s) => {
              const out = s.output_item_id ? item[s.output_item_id] : null;
              const qty = out ? lm.get(out.id, s.location_id) : 0;
              const bom = inputs.filter((x) => x.stage_id === s.id);
              return (
                <div key={s.id} className="flex shrink-0 items-stretch gap-3">
                  <div className="self-center text-xl text-slate-300">→</div>
                  <div className="w-60 rounded-xl border border-indigo-200 bg-white p-3 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-indigo-600">STEP {s.seq}</span>
                      <Link href={`/systems/${id}/run?stage=${s.id}`} className="text-xs text-indigo-600 hover:underline">
                        Run ▶
                      </Link>
                    </div>
                    <div className="font-semibold">{s.name}</div>
                    <div className="truncate text-xs text-slate-500">Bucket: {loc[s.location_id]?.name}</div>
                    <div className="my-2 rounded-lg bg-indigo-50 px-2 py-1.5">
                      <div className="text-2xl font-semibold text-indigo-700 tabular-nums">
                        {out ? fmtQty(qty) : "—"}
                      </div>
                      <div className="truncate text-xs text-indigo-700/80">
                        {out ? `${out.uom} · ${out.name}` : "no output item"}
                      </div>
                    </div>
                    {bom.length > 0 && (
                      <ul className="space-y-0.5 text-xs text-slate-600">
                        {bom.map((b) => (
                          <li key={b.id} className="flex justify-between gap-2">
                            <span className="truncate">{item[b.item_id]?.name}</span>
                            <span className="shrink-0 tabular-nums">
                              {fmtQty(b.qty_per_unit, 6)} {item[b.item_id]?.uom}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <h2 className="text-sm font-semibold text-slate-700 uppercase">Processes (buckets)</h2>
          {stages.map((s) => (
            <details key={s.id} className="card group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                  {s.seq}
                </span>
                <span className="font-medium">{s.name}</span>
                <span className="text-xs text-slate-500">
                  {inputs.filter((x) => x.stage_id === s.id).length} materials ·{" "}
                  {s.output_item_id ? `→ ${item[s.output_item_id]?.name}` : "no output"}
                </span>
                <span className="ml-auto text-xs text-indigo-600 group-open:hidden">Edit</span>
              </summary>
              <div className="space-y-3 border-t border-slate-100 p-4">
                <StageEditor
                  systemId={id}
                  items={itemOpts}
                  locations={locOpts}
                  defaultSeq={s.seq}
                  stage={{
                    ...s,
                    inputs: inputs.filter((x) => x.stage_id === s.id),
                  }}
                />
                <ActionForm action={deleteStage}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="system_id" value={id} />
                  <SubmitButton className="btn-danger btn-sm" confirm={`Remove process "${s.name}"?`}>
                    Remove process
                  </SubmitButton>
                </ActionForm>
              </div>
            </details>
          ))}
          <details className="card" open={stages.length === 0}>
            <summary className="cursor-pointer list-none px-4 py-3 font-medium text-indigo-700">+ Add process</summary>
            <div className="border-t border-slate-100 p-4">
              <StageEditor
                systemId={id}
                items={itemOpts}
                locations={locOpts}
                defaultSeq={(stages[stages.length - 1]?.seq ?? 0) + 1}
              />
            </div>
          </details>

          <Card title="Material requirement planner">
            <Planner lines={[...planMap.values()]} finishedName={finishedName ?? "units"} />
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="System details">
            <ActionForm action={updateSystem}>
              <input type="hidden" name="id" value={id} />
              <Field label="Name">
                <input className="input" name="name" defaultValue={system.name} required />
              </Field>
              <Field label="Description">
                <textarea className="input" name="description" rows={3} defaultValue={system.description ?? ""} />
              </Field>
              <SubmitButton className="btn-secondary">Save</SubmitButton>
            </ActionForm>
          </Card>
          <Card title="How it works">
            <ol className="list-decimal space-y-1.5 pl-4 text-sm text-slate-600">
              <li>Each process has a bucket (location) holding the units it produced.</li>
              <li>
                Running a process takes N units from the previous bucket, consumes its materials (N × qty per unit) from
                a raw material store and adds the good output to its own bucket.
              </li>
              <li>Output lower than input is recorded as rejection / scrap.</li>
              <li>Sell finished goods — or any raw item directly — from Record movement → Sale.</li>
            </ol>
          </Card>
          <Card title="Danger zone">
            <ActionForm action={deleteSystem}>
              <input type="hidden" name="id" value={id} />
              <p className="text-xs text-slate-500">
                Deletes the system and its process definitions. Stock, locations and ledger history are kept.
              </p>
              <SubmitButton className="btn-danger" confirm={`Delete system "${system.name}"?`}>
                Delete system
              </SubmitButton>
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
