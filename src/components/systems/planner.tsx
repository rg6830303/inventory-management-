"use client";

import { useState } from "react";

export interface PlanLine {
  item_id: string;
  name: string;
  sku: string;
  uom: string;
  per_unit: number;
  available: number;
  stages: string[];
}

const f = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 3 });

export function Planner({ lines, finishedName }: { lines: PlanLine[]; finishedName: string }) {
  const [target, setTarget] = useState("1000");
  const n = Number(target) || 0;
  const maxFromStock = lines.length
    ? Math.floor(Math.min(...lines.map((l) => l.available / l.per_unit)))
    : 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="label">Plan to make ({finishedName})</span>
          <input className="input w-40" type="number" min="0" value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <p className="pb-2 text-sm text-slate-500">
          Raw stock on hand is enough for about <b className="text-slate-800">{f(Math.max(0, maxFromStock))}</b> units from
          scratch (ignores WIP already in buckets).
        </p>
      </div>
      {lines.length === 0 ? (
        <p className="text-sm text-slate-500">Add materials to the stages to see requirements.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Material</th>
                <th>Used in</th>
                <th className="text-right!">Per unit</th>
                <th className="text-right!">Required</th>
                <th className="text-right!">In stores</th>
                <th className="text-right!">Shortage</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const req = l.per_unit * n;
                const short = Math.max(0, req - l.available);
                return (
                  <tr key={l.item_id}>
                    <td>
                      {l.name} <span className="text-xs text-slate-400">{l.sku}</span>
                    </td>
                    <td className="text-xs text-slate-500">{l.stages.join(", ")}</td>
                    <td className="num">{f(l.per_unit)}</td>
                    <td className="num">
                      {f(req)} {l.uom}
                    </td>
                    <td className="num">{f(l.available)}</td>
                    <td className={`num font-semibold ${short > 0 ? "text-red-600" : "text-emerald-600"}`}>
                      {short > 0 ? `${f(short)} ${l.uom}` : "OK"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
