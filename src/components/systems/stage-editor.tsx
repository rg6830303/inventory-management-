"use client";

import { useActionState, useState } from "react";
import type { ActionState } from "@/lib/types";
import { FormMessage, SubmitButton } from "@/components/action-form";
import { saveStage } from "@/app/(app)/systems/actions";

export interface Opt {
  id: string;
  name: string;
  sku?: string;
  uom?: string;
  category?: string;
}

interface StageValue {
  id?: string;
  name?: string;
  seq?: number;
  description?: string | null;
  output_item_id?: string | null;
  location_id?: string;
  inputs?: { item_id: string; qty_per_unit: number; note?: string | null }[];
}

export function StageEditor({
  systemId,
  stage,
  items,
  locations,
  defaultSeq,
  onDone,
}: {
  systemId: string;
  stage?: StageValue;
  items: Opt[];
  locations: Opt[];
  defaultSeq: number;
  onDone?: () => void;
}) {
  const [outputMode, setOutputMode] = useState<"existing" | "new" | "none">(
    stage ? (stage.output_item_id ? "existing" : "none") : "new",
  );
  const [locMode, setLocMode] = useState<"existing" | "new">(stage ? "existing" : "new");
  const [rows, setRows] = useState(
    (stage?.inputs ?? []).map((r) => ({ item_id: r.item_id, qty: String(r.qty_per_unit), note: r.note ?? "" })),
  );
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await saveStage(prev, fd);
    if (res?.ok && !stage) {
      setRows([]);
      onDone?.();
    }
    return res;
  }, undefined);

  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const inputJson = JSON.stringify(
    rows.filter((r) => r.item_id && Number(r.qty) > 0).map((r) => ({
      item_id: r.item_id,
      qty_per_unit: Number(r.qty),
      note: r.note,
    })),
  );

  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      {stage?.id && <input type="hidden" name="id" value={stage.id} />}
      <input type="hidden" name="system_id" value={systemId} />
      <input type="hidden" name="inputs" value={inputJson} />
      <input type="hidden" name="output_mode" value={outputMode} />
      <input type="hidden" name="location_mode" value={locMode} />

      <div className="grid gap-3 sm:grid-cols-6">
        <label className="block sm:col-span-1">
          <span className="label">Step #</span>
          <input className="input" name="seq" type="number" min={1} defaultValue={stage?.seq ?? defaultSeq} />
        </label>
        <label className="block sm:col-span-2">
          <span className="label">Process / bucket name</span>
          <input
            className="input"
            name="name"
            required
            defaultValue={stage?.name}
            placeholder="e.g. Colour & Printing"
          />
        </label>
        <label className="block sm:col-span-3">
          <span className="label">Description</span>
          <input className="input" name="description" defaultValue={stage?.description ?? ""} />
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <fieldset className="rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-xs font-semibold text-slate-600 uppercase">Output of this process</legend>
          <div className="mb-2 flex flex-wrap gap-3 text-sm">
            {(["new", "existing", "none"] as const).map((m) => (
              <label key={m} className="flex items-center gap-1.5">
                <input type="radio" checked={outputMode === m} onChange={() => setOutputMode(m)} />
                {m === "new" ? "Create new item" : m === "existing" ? "Existing item" : "No output (consume only)"}
              </label>
            ))}
          </div>
          {outputMode === "existing" && (
            <select className="input" name="output_item_id" defaultValue={stage?.output_item_id ?? ""}>
              <option value="">Select item…</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.sku})
                </option>
              ))}
            </select>
          )}
          {outputMode === "new" && (
            <div className="grid grid-cols-3 gap-2">
              <input
                className="input col-span-3"
                name="new_output_name"
                placeholder="Item name (default: System – Process)"
              />
              <select className="input col-span-2" name="new_output_category" defaultValue="wip">
                <option value="wip">Work in progress</option>
                <option value="finished">Finished good</option>
              </select>
              <input className="input" name="new_output_uom" defaultValue="pcs" />
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">
            Units produced here go into this process&apos;s bucket and are consumed by the next step.
          </p>
        </fieldset>

        <fieldset className="rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-xs font-semibold text-slate-600 uppercase">Bucket (stock location)</legend>
          <div className="mb-2 flex gap-3 text-sm">
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={locMode === "new"} onChange={() => setLocMode("new")} />
              Create bucket automatically
            </label>
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={locMode === "existing"} onChange={() => setLocMode("existing")} />
              Use existing location
            </label>
          </div>
          {locMode === "existing" && (
            <select className="input" name="location_id" defaultValue={stage?.location_id ?? ""}>
              <option value="">Select location…</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          )}
        </fieldset>
      </div>

      <fieldset className="rounded-lg border border-slate-200 p-3">
        <legend className="px-1 text-xs font-semibold text-slate-600 uppercase">
          Raw goods / items used per 1 unit processed
        </legend>
        {rows.length === 0 && (
          <p className="mb-2 text-sm text-slate-500">No materials yet — add plastic, colours, thread, etc.</p>
        )}
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-12 items-center gap-2">
              <select
                className="input col-span-6"
                value={r.item_id}
                onChange={(e) => setRows((s) => s.map((x, j) => (j === i ? { ...x, item_id: e.target.value } : x)))}
              >
                <option value="">Select item…</option>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.sku})
                  </option>
                ))}
              </select>
              <input
                className="input col-span-3"
                type="number"
                step="any"
                min="0"
                placeholder="Qty / unit"
                value={r.qty}
                onChange={(e) => setRows((s) => s.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))}
              />
              <span className="col-span-2 truncate text-xs text-slate-500">
                {byId[r.item_id]?.uom ?? ""} per unit
              </span>
              <button
                type="button"
                className="col-span-1 text-slate-400 hover:text-red-600"
                onClick={() => setRows((s) => s.filter((_, j) => j !== i))}
                aria-label="Remove"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="btn-secondary btn-sm mt-3"
          onClick={() => setRows((s) => [...s, { item_id: "", qty: "", note: "" }])}
        >
          + Add material
        </button>
      </fieldset>

      <div className="flex justify-end gap-2">
        <SubmitButton>{stage?.id ? "Save stage" : "Add stage"}</SubmitButton>
      </div>
    </form>
  );
}
