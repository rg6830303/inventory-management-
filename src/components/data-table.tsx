"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { cx } from "@/lib/format";

export type Cell = string | number | boolean | null;

export interface Column {
  key: string;
  label: string;
  type?: "text" | "qty" | "money" | "badge" | "bool";
  /** for badge columns: value -> tailwind classes */
  tones?: Record<string, string>;
  /** highlight qty cell red when row[flagKey] is truthy */
  flagKey?: string;
  /** render zero quantities as a dimmed dash */
  dimZero?: boolean;
  sticky?: boolean;
  total?: boolean;
}

export interface Filter {
  key: string;
  label: string;
  options: { value: string; label: string }[];
}

const currency = process.env.NEXT_PUBLIC_CURRENCY || "INR";

function fmt(c: Column, v: Cell): string {
  if (v === null || v === undefined || v === "") return "";
  if (c.type === "qty") return Number(v).toLocaleString("en-IN", { maximumFractionDigits: 3 });
  if (c.type === "money")
    return Number(v).toLocaleString("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    });
  if (c.type === "bool") return v ? "Yes" : "No";
  return String(v);
}

function csvEscape(s: string) {
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function DataTable({
  columns,
  rows,
  filters = [],
  hrefKey,
  searchKeys,
  exportName = "export",
  emptyText = "No records",
  toggles = [],
}: {
  columns: Column[];
  rows: Record<string, Cell>[];
  filters?: Filter[];
  /** row field containing a link target */
  hrefKey?: string;
  searchKeys?: string[];
  exportName?: string;
  emptyText?: string;
  /** boolean toggles: show only rows where key is truthy */
  toggles?: { key: string; label: string }[];
}) {
  const [q, setQ] = useState("");
  const [filterVals, setFilterVals] = useState<Record<string, string>>({});
  const [toggleVals, setToggleVals] = useState<Record<string, boolean>>({});
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    const keys = searchKeys ?? columns.filter((c) => !c.type || c.type === "text").map((c) => c.key);
    let out = rows.filter((r) => {
      if (term && !keys.some((k) => String(r[k] ?? "").toLowerCase().includes(term))) return false;
      for (const f of filters) {
        const v = filterVals[f.key];
        if (v && String(r[f.key]) !== v) return false;
      }
      for (const t of toggles) if (toggleVals[t.key] && !r[t.key]) return false;
      return true;
    });
    if (sort) {
      out = [...out].sort((a, b) => {
        const av = a[sort.key];
        const bv = b[sort.key];
        if (typeof av === "number" || typeof bv === "number")
          return (Number(av ?? 0) - Number(bv ?? 0)) * sort.dir;
        return String(av ?? "").localeCompare(String(bv ?? "")) * sort.dir;
      });
    }
    return out;
  }, [rows, q, filterVals, toggleVals, sort, columns, filters, toggles, searchKeys]);

  const totals = useMemo(() => {
    const t: Record<string, number> = {};
    for (const c of columns)
      if (c.total) t[c.key] = visible.reduce((s, r) => s + Number(r[c.key] ?? 0), 0);
    return t;
  }, [visible, columns]);
  const hasTotals = columns.some((c) => c.total);

  function exportCsv() {
    const head = columns.map((c) => csvEscape(c.label)).join(",");
    const body = visible
      .map((r) =>
        columns
          .map((c) => {
            const v = r[c.key];
            if (c.type === "qty" || c.type === "money") return v === null ? "" : String(v);
            return csvEscape(v === null || v === undefined ? "" : String(v));
          })
          .join(","),
      )
      .join("\n");
    const blob = new Blob([head + "\n" + body], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${exportName}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <input
          className="input max-w-xs"
          placeholder="Search…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {filters.map((f) => (
          <select
            key={f.key}
            className="input w-auto"
            value={filterVals[f.key] ?? ""}
            onChange={(e) => setFilterVals((s) => ({ ...s, [f.key]: e.target.value }))}
          >
            <option value="">All {f.label}</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ))}
        {toggles.map((t) => (
          <label key={t.key} className="flex items-center gap-1.5 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={!!toggleVals[t.key]}
              onChange={(e) => setToggleVals((s) => ({ ...s, [t.key]: e.target.checked }))}
            />
            {t.label}
          </label>
        ))}
        <div className="ml-auto flex items-center gap-3 text-xs text-slate-500">
          <span>
            {visible.length} of {rows.length}
          </span>
          <button type="button" className="btn-secondary btn-sm" onClick={exportCsv}>
            Export CSV
          </button>
        </div>
      </div>
      <div className="max-h-[70vh] overflow-auto">
        <table className="tbl">
          <thead>
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  className={cx(
                    "cursor-pointer select-none hover:text-slate-800",
                    (c.type === "qty" || c.type === "money") && "text-right!",
                    c.sticky && "left-0 z-20",
                  )}
                  onClick={() =>
                    setSort((s) =>
                      s?.key === c.key ? { key: c.key, dir: s.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 },
                    )
                  }
                >
                  {c.label}
                  {sort?.key === c.key ? (sort.dir === 1 ? " ▲" : " ▼") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="py-10 text-center text-slate-500">
                  {emptyText}
                </td>
              </tr>
            )}
            {visible.map((r, i) => (
              <tr key={String(r.id ?? i)}>
                {columns.map((c, ci) => {
                  const v = r[c.key];
                  const text = fmt(c, v);
                  const isNum = c.type === "qty" || c.type === "money";
                  const flagged = c.flagKey && r[c.flagKey];
                  const neg = isNum && Number(v) < 0;
                  let content: React.ReactNode = text;
                  if (c.type === "badge" && text)
                    content = (
                      <span
                        className={cx(
                          "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                          c.tones?.[String(v)] ?? "bg-slate-100 text-slate-700",
                        )}
                      >
                        {text}
                      </span>
                    );
                  if (c.dimZero && isNum && Number(v ?? 0) === 0)
                    content = <span className="text-slate-300">–</span>;
                  if (ci === 0 && hrefKey && r[hrefKey])
                    content = (
                      <Link
                        href={String(r[hrefKey])}
                        className="font-medium text-indigo-700 hover:underline"
                      >
                        {text}
                      </Link>
                    );
                  return (
                    <td
                      key={c.key}
                      className={cx(
                        isNum && "num",
                        (!!flagged || neg) && "font-semibold text-red-600",
                        c.sticky && "sticky left-0 bg-white",
                      )}
                    >
                      {content}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {hasTotals && visible.length > 0 && (
            <tfoot>
              <tr className="bg-slate-50 font-semibold">
                {columns.map((c, i) => (
                  <td key={c.key} className={cx("border-t border-slate-200 px-3 py-2", c.total && "num")}>
                    {i === 0 ? "Total" : c.total ? fmt(c, totals[c.key]) : ""}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
