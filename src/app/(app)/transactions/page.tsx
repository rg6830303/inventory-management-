import Link from "next/link";
import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, num } from "@/lib/format";
import { TXN_LABELS, type Transaction } from "@/lib/types";

export const metadata: Metadata = { title: "Stock ledger" };

const TONES: Record<string, string> = {
  [TXN_LABELS.receipt]: "bg-emerald-50 text-emerald-700",
  [TXN_LABELS.sale]: "bg-sky-50 text-sky-700",
  [TXN_LABELS.issue]: "bg-amber-50 text-amber-700",
  [TXN_LABELS.transfer]: "bg-violet-50 text-violet-700",
  [TXN_LABELS.production]: "bg-indigo-50 text-indigo-700",
  [TXN_LABELS.reversal]: "bg-red-50 text-red-700",
};

export default async function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  const sp = await searchParams;
  const limit = Math.min(Number(sp.limit) || 500, 5000);
  const sb = await createClient();
  const { data, error } = await sb
    .from("transactions")
    .select("*, system:systems(name), stage:stages(name), moves:stock_moves(qty, unit_cost)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  type Row = Transaction & {
    system: { name: string } | null;
    stage: { name: string } | null;
    moves: { qty: number; unit_cost: number }[];
  };
  const rows = ((data ?? []) as Row[]).map((t) => ({
    id: t.id,
    href: `/transactions/${t.id}`,
    number: `#${t.number}`,
    date: fmtDate(t.created_at),
    type: TXN_LABELS[t.type],
    ref: t.ref ?? "",
    process: t.stage ? `${t.system?.name ?? ""} › ${t.stage.name}` : "",
    lines: t.moves.length,
    units_in: t.moves.filter((m) => num(m.qty) > 0).reduce((s, m) => s + num(m.qty), 0),
    units_out: t.moves.filter((m) => num(m.qty) < 0).reduce((s, m) => s - num(m.qty), 0),
    status: t.reversed_by ? "Reversed" : "",
    by: t.created_by_email ?? "",
    note: t.note ?? "",
  }));

  return (
    <>
      <PageHeader
        title="Stock ledger"
        subtitle="Every stock change is an immutable transaction. Mistakes are corrected by reversal."
        actions={
          <Link href="/transactions/new" className="btn-primary">
            + Record movement
          </Link>
        }
      />
      <DataTable
        exportName="stock-ledger"
        hrefKey="href"
        searchKeys={["number", "ref", "process", "note", "by"]}
        columns={[
          { key: "number", label: "No." },
          { key: "date", label: "Date" },
          { key: "type", label: "Type", type: "badge", tones: TONES },
          { key: "ref", label: "Reference" },
          { key: "process", label: "System › process" },
          { key: "lines", label: "Lines", type: "qty" },
          { key: "units_in", label: "Qty in", type: "qty", dimZero: true },
          { key: "units_out", label: "Qty out", type: "qty", dimZero: true },
          { key: "status", label: "Status", type: "badge", tones: { Reversed: "bg-red-50 text-red-700" } },
          { key: "by", label: "By" },
          { key: "note", label: "Note" },
        ]}
        rows={rows}
        filters={[
          {
            key: "type",
            label: "types",
            options: Object.values(TXN_LABELS).map((l) => ({ value: l, label: l })),
          },
        ]}
      />
      {rows.length >= limit && (
        <p className="mt-3 text-sm text-slate-500">
          Showing latest {limit}.{" "}
          <Link className="text-indigo-600 hover:underline" href={`/transactions?limit=${limit * 2}`}>
            Load more
          </Link>
        </p>
      )}
    </>
  );
}
