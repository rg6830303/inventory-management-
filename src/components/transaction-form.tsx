"use client";

import { useActionState, useMemo, useState } from "react";
import type { ActionState } from "@/lib/types";
import { FormMessage } from "@/components/action-form";
import { postTransaction } from "@/app/(app)/transactions/actions";
import { cx } from "@/lib/format";

type Type = "receipt" | "sale" | "issue" | "transfer" | "adjustment";

const TYPES: { value: Type; label: string; help: string }[] = [
  { value: "receipt", label: "Receipt / Purchase", help: "Goods received from supplier or opening stock — adds stock." },
  { value: "sale", label: "Sale / Dispatch", help: "Sell finished goods or any raw item directly — removes stock." },
  { value: "issue", label: "Issue / Write-off", help: "Consume, sample, damage or scrap outside a production run." },
  { value: "transfer", label: "Transfer", help: "Move stock between stores / buckets." },
  { value: "adjustment", label: "Stock count", help: "Enter the physically counted quantity; the difference is posted." },
];

interface Opt {
  id: string;
  name: string;
  sku: string;
  uom: string;
  unit_cost: number;
  sale_price: number;
}

interface Line {
  item_id: string;
  location_id: string;
  to_location_id: string;
  qty: string;
  unit_cost: string;
}

const f = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 4 });

export function TransactionForm({
  items,
  locations,
  levels,
  defaultType = "receipt",
  defaultItem,
  defaultLocation,
}: {
  items: Opt[];
  locations: { id: string; name: string; kind: string }[];
  levels: Record<string, number>; // `${item}|${loc}` -> qty
  defaultType?: Type;
  defaultItem?: string;
  defaultLocation?: string;
}) {
  const [type, setType] = useState<Type>(defaultType);
  const firstStore = defaultLocation ?? locations.find((l) => l.kind === "store")?.id ?? locations[0]?.id ?? "";
  const blank = (): Line => ({ item_id: "", location_id: firstStore, to_location_id: "", qty: "", unit_cost: "" });
  const [lines, setLines] = useState<Line[]>([{ ...blank(), item_id: defaultItem ?? "" }]);
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await postTransaction(prev, fd);
    if (res?.ok) setLines([blank()]);
    return res;
  }, undefined);

  const byId = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items]);
  const onHand = (item: string, loc: string) => levels[`${item}|${loc}`] ?? 0;
  const set = (i: number, patch: Partial<Line>) => setLines((s) => s.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const payload = JSON.stringify(
    lines
      .filter((l) => l.item_id && l.location_id && l.qty !== "")
      .map((l) => ({
        item_id: l.item_id,
        location_id: l.location_id,
        to_location_id: type === "transfer" ? l.to_location_id : undefined,
        qty: Number(l.qty),
        unit_cost: l.unit_cost === "" ? undefined : Number(l.unit_cost),
      })),
  );

  const total = lines.reduce((s, l) => {
    const it = byId[l.item_id];
    if (!it || !l.qty) return s;
    const price = l.unit_cost !== "" ? Number(l.unit_cost) : type === "sale" ? it.sale_price : it.unit_cost;
    return s + Number(l.qty) * price;
  }, 0);

  const help = TYPES.find((t) => t.value === type)?.help;
  const showCost = type === "receipt" || type === "sale";

  return (
    <form action={action} className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="lines" value={payload} />

      <div className="flex flex-wrap gap-2">
        {TYPES.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setType(t.value)}
            className={cx(
              "rounded-lg border px-3 py-2 text-sm font-medium transition",
              type === t.value
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-slate-500">{help}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">
            Reference ({type === "receipt" ? "PO / GRN / invoice" : type === "sale" ? "invoice / customer" : "ref"})
          </span>
          <input className="input" name="ref" />
        </label>
        <label className="block">
          <span className="label">Note</span>
          <input className="input" name="note" />
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="tbl">
          <thead>
            <tr>
              <th className="min-w-56">Item</th>
              <th className="min-w-44">{type === "transfer" ? "From" : "Location"}</th>
              {type === "transfer" && <th className="min-w-44">To</th>}
              <th className="text-right!">On hand</th>
              <th className="text-right!">{type === "adjustment" ? "Counted qty" : "Quantity"}</th>
              {showCost && <th className="text-right!">{type === "sale" ? "Price" : "Unit cost"}</th>}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const it = byId[l.item_id];
              const have = l.item_id && l.location_id ? onHand(l.item_id, l.location_id) : 0;
              const q = Number(l.qty) || 0;
              const short = (type === "sale" || type === "issue" || type === "transfer") && q > have;
              const diff = type === "adjustment" && l.qty !== "" ? q - have : null;
              return (
                <tr key={i}>
                  <td>
                    <select className="input" value={l.item_id} onChange={(e) => set(i, { item_id: e.target.value })}>
                      <option value="">Select item…</option>
                      {items.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} ({o.sku})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      className="input"
                      value={l.location_id}
                      onChange={(e) => set(i, { location_id: e.target.value })}
                    >
                      {locations.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  {type === "transfer" && (
                    <td>
                      <select
                        className="input"
                        value={l.to_location_id}
                        onChange={(e) => set(i, { to_location_id: e.target.value })}
                      >
                        <option value="">Select…</option>
                        {locations
                          .filter((o) => o.id !== l.location_id)
                          .map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                      </select>
                    </td>
                  )}
                  <td className="num whitespace-nowrap text-slate-500">
                    {l.item_id ? `${f(have)} ${it?.uom ?? ""}` : ""}
                  </td>
                  <td className="num">
                    <input
                      className={cx("input ml-auto w-28 text-right", short && "border-red-400")}
                      type="number"
                      step="any"
                      min="0"
                      value={l.qty}
                      onChange={(e) => set(i, { qty: e.target.value })}
                    />
                    {diff !== null && diff !== 0 && (
                      <div className={cx("text-xs", diff < 0 ? "text-red-600" : "text-emerald-600")}>
                        {diff > 0 ? "+" : ""}
                        {f(diff)}
                      </div>
                    )}
                    {short && <div className="text-xs text-red-600">exceeds stock</div>}
                  </td>
                  {showCost && (
                    <td className="num">
                      <input
                        className="input ml-auto w-28 text-right"
                        type="number"
                        step="any"
                        min="0"
                        placeholder={it ? String(type === "sale" ? it.sale_price : it.unit_cost) : ""}
                        value={l.unit_cost}
                        onChange={(e) => set(i, { unit_cost: e.target.value })}
                      />
                    </td>
                  )}
                  <td>
                    <button
                      type="button"
                      className="text-slate-400 hover:text-red-600"
                      onClick={() => setLines((s) => (s.length > 1 ? s.filter((_, j) => j !== i) : [blank()]))}
                      aria-label="Remove line"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => setLines((s) => [...s, { ...blank(), location_id: s[s.length - 1]?.location_id ?? firstStore }])}
        >
          + Add line
        </button>
        <div className="flex items-center gap-3">
          {showCost && total > 0 && (
            <span className="text-sm text-slate-600">
              Total:{" "}
              <b>
                {total.toLocaleString("en-IN", {
                  style: "currency",
                  currency: process.env.NEXT_PUBLIC_CURRENCY || "INR",
                })}
              </b>
            </span>
          )}
          <button type="submit" name="_another" value="1" className="btn-secondary">
            Post & add another
          </button>
          <button type="submit" className="btn-primary">
            Post {TYPES.find((t) => t.value === type)?.label.split(" ")[0].toLowerCase()}
          </button>
        </div>
      </div>
    </form>
  );
}
