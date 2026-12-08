import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import { getLocations, getStockLevels, getSystems } from "@/lib/data";
import { fmtQty } from "@/lib/format";
import { LOCATION_KINDS } from "@/lib/types";
import { deleteLocation, saveLocation } from "./actions";

export const metadata: Metadata = { title: "Locations" };

export default async function LocationsPage() {
  const [locations, levels, systems] = await Promise.all([getLocations(), getStockLevels(), getSystems()]);
  const sysName = Object.fromEntries(systems.map((s) => [s.id, s.name]));
  const kindLabel = Object.fromEntries(LOCATION_KINDS.map((k) => [k.value, k.label]));
  const stats = (id: string) => {
    const ls = levels.filter((l) => l.location_id === id);
    return { items: ls.length, units: ls.reduce((s, l) => s + l.qty, 0) };
  };

  return (
    <>
      <PageHeader
        title="Locations / buckets"
        subtitle="Where stock physically sits: stores, process buckets (auto-created per stage) and finished goods"
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          {locations.map((l) => {
            const s = stats(l.id);
            return (
              <details key={l.id} className="card group">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3">
                  <span className="font-medium">{l.name}</span>
                  <Badge tone={l.kind === "stage" ? "indigo" : l.kind === "finished" ? "green" : "sky"}>
                    {kindLabel[l.kind]}
                  </Badge>
                  {l.system_id && <Badge>{sysName[l.system_id]}</Badge>}
                  <span className="ml-auto text-xs text-slate-500">
                    {s.items} items · {fmtQty(s.units)} units
                  </span>
                  <span className="text-xs text-indigo-600 group-open:hidden">Edit</span>
                </summary>
                <div className="space-y-3 border-t border-slate-100 p-4">
                  <ActionForm action={saveLocation}>
                    <input type="hidden" name="id" value={l.id} />
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label="Name">
                        <input className="input" name="name" defaultValue={l.name} required />
                      </Field>
                      <Field label="Kind">
                        <select className="input" name="kind" defaultValue={l.kind}>
                          {LOCATION_KINDS.map((k) => (
                            <option key={k.value} value={k.value}>
                              {k.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Description">
                        <input className="input" name="description" defaultValue={l.description ?? ""} />
                      </Field>
                    </div>
                    <SubmitButton className="btn-secondary btn-sm">Save</SubmitButton>
                  </ActionForm>
                  <ActionForm action={deleteLocation}>
                    <input type="hidden" name="id" value={l.id} />
                    <SubmitButton className="btn-danger btn-sm" confirm={`Delete ${l.name}?`}>
                      Delete
                    </SubmitButton>
                  </ActionForm>
                </div>
              </details>
            );
          })}
        </div>
        <Card title="Add location">
          <ActionForm action={saveLocation} resetOnSuccess>
            <Field label="Name">
              <input className="input" name="name" required placeholder="Raw Material Store" />
            </Field>
            <Field label="Kind">
              <select className="input" name="kind" defaultValue="store">
                {LOCATION_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Description">
              <input className="input" name="description" />
            </Field>
            <SubmitButton>Add location</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
