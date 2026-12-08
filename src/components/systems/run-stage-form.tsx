"use client";

import { useActionState, useMemo, useState } from "react";
import { FormMessage, SubmitButton } from "@/components/action-form";
import { runStage } from "@/app/(app)/systems/actions";

export interface RunStage {
  id: string;
  seq: number;
  name: string;
  bucket: string;
  output: { name: string; uom: string } | null;
  prev: { name: string; itemName: string; bucket: string; available: number; uom: string } | null;
  inputs: { item_id: string; name: string; uom: string; qty_per_unit: number; available: Record<string, number> }[];
}

const f = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 4 });

export function RunStageForm({
  systemId,
  stages,
  stores,
  defaultStage,
  defaultStore,
}: {
  systemId: string;
  stages: RunStage[];
  stores: { id: string; name: string }[];
  defaultStage?: string;
  defaultStore?: string;
}) {
  const [state, action] = useActionState(runStage, undefined);
  const [stageId, setStageId] = useState(defaultStage ?? stages[0]?.id ?? "");
  const [inQty, setInQty] = useState("");
  const [outQty, setOutQty] = useState("");
  const [store, setStore] = useState(defaultStore ?? stores[0]?.id ?? "");
  const [overrides, setOverrides] = useState<Record<string, string>>({});

  const stage = stages.find((s) => s.id === stageId);
  const qty = Number(inQty) || 0;
  const out = outQty === "" ? qty : Number(outQty) || 0;

  const maxRunnable = useMemo(() => {
    if (!stage) return 0;
    const limits: number[] = [];
    if (stage.prev) limits.push(stage.prev.available);
    for (const i of stage.inputs) limits.push((i.available[store] ?? 0) / i.qty_per_unit);
    return limits.length ? Math.max(0, Math.floor(Math.min(...limits))) : Infinity;
  }, [stage, store]);

  const lines =
    stage?.inputs.map((i) => {
      const planned = i.qty_per_unit * qty;
      const actual = overrides[i.item_id] !== undefined && overrides[i.item_id] !== "" ? Number(overrides[i.item_id]) : planned;
      const avail = i.available[store] ?? 0;
      return { ...i, planned, actual, avail, short: actual > avail };
    }) ?? [];
  const prevShort = stage?.prev ? qty > stage.prev.available : false;
  const anyShort = prevShort || lines.some((l) => l.short);

  const overrideJson = JSON.stringify(
    Object.entries(overrides)
      .filter(([, v]) => v !== "")
      .map(([item_id, v]) => ({ item_id, qty: Number(v) })),
  );

  return (
    <form action={action} className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="system_id" value={systemId} />
      <input type="hidden" name="overrides" value={overrideJson} />

      <div className="grid gap-3 md:grid-cols-4">
        <label className="block md:col-span-2">
          <span className="label">Process / stage</span>
          <select
            className="input"
            name="stage_id"
            value={stageId}
            onChange={(e) => {
              setStageId(e.target.value);
              setOverrides({});
            }}
          >
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.seq}. {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block md:col-span-2">
          <span className="label">Consume raw materials from</span>
          <select className="input" name="source_location" value={store} onChange={(e) => setStore(e.target.value)}>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Units processed (input)</span>
          <input
            className="input"
            name="input_qty"
            type="number"
            step="any"
            min="0"
            required
            value={inQty}
            onChange={(e) => setInQty(e.target.value)}
          />
          {stage && Number.isFinite(maxRunnable) && (
            <button
              type="button"
              className="mt-1 text-xs text-indigo-600 hover:underline"
              onClick={() => setInQty(String(maxRunnable))}
            >
              Max possible now: {f(maxRunnable)}
            </button>
          )}
        </label>
        <label className="block">
          <span className="label">Good output units</span>
          <input
            className="input"
            name="output_qty"
            type="number"
            step="any"
            min="0"
            placeholder={inQty || "same as input"}
            value={outQty}
            onChange={(e) => setOutQty(e.target.value)}
          />
          {qty > 0 && out < qty && <span className="mt-1 block text-xs text-amber-600">Rejected / scrap: {f(qty - out)}</span>}
        </label>
        <label className="block">
          <span className="label">Reference (batch / job no.)</span>
          <input className="input" name="ref" placeholder="BATCH-001" />
        </label>
        <label className="block">
          <span className="label">Note</span>
          <input className="input" name="note" />
        </label>
      </div>

      {stage && (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="tbl">
            <thead>
              <tr>
                <th>Movement</th>
                <th>Item</th>
                <th>From / to</th>
                <th className="text-right!">Available</th>
                <th className="text-right!">Planned</th>
                <th className="text-right!">Actual used</th>
              </tr>
            </thead>
            <tbody>
              {stage.prev && (
                <tr className={prevShort ? "bg-red-50" : ""}>
                  <td className="text-slate-500">Take WIP from previous step</td>
                  <td>{stage.prev.itemName}</td>
                  <td>{stage.prev.bucket}</td>
                  <td className="num">{f(stage.prev.available)}</td>
                  <td className="num">{f(qty)}</td>
                  <td className={`num font-medium ${prevShort ? "text-red-600" : ""}`}>
                    −{f(qty)} {stage.prev.uom}
                  </td>
                </tr>
              )}
              {lines.map((l) => (
                <tr key={l.item_id} className={l.short ? "bg-red-50" : ""}>
                  <td className="text-slate-500">Consume material</td>
                  <td>{l.name}</td>
                  <td>{stores.find((s) => s.id === store)?.name}</td>
                  <td className="num">{f(l.avail)}</td>
                  <td className="num">
                    {f(l.planned)} <span className="text-xs text-slate-400">({f(l.qty_per_unit)}/u)</span>
                  </td>
                  <td className="num">
                    <input
                      className="input ml-auto w-28 text-right"
                      type="number"
                      step="any"
                      min="0"
                      placeholder={f(l.planned)}
                      value={overrides[l.item_id] ?? ""}
                      onChange={(e) => setOverrides((s) => ({ ...s, [l.item_id]: e.target.value }))}
                    />
                    <span className="ml-1 text-xs text-slate-500">{l.uom}</span>
                  </td>
                </tr>
              ))}
              {stage.output && (
                <tr className="bg-emerald-50/50">
                  <td className="text-slate-500">Produce into bucket</td>
                  <td>{stage.output.name}</td>
                  <td>{stage.bucket}</td>
                  <td></td>
                  <td></td>
                  <td className="num font-medium text-emerald-700">
                    +{f(out)} {stage.output.uom}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {anyShort && (
        <p className="text-sm text-red-600">
          Not enough stock for highlighted rows. The run will be rejected unless negative stock is allowed in Settings.
        </p>
      )}

      <div className="flex justify-end">
        <SubmitButton pendingText="Posting…">Record production run</SubmitButton>
      </div>
    </form>
  );
}
