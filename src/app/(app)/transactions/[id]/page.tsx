import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, PageHeader, TXN_TONE } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, fmtMoney, fmtQty, num } from "@/lib/format";
import { TXN_LABELS, type Transaction } from "@/lib/types";
import { reverseTransaction } from "../actions";

const ROLE_LABEL: Record<string, string> = {
  line: "",
  consume: "Material consumed",
  wip_in: "WIP from previous step",
  output: "Output produced",
};

export default async function TransactionPage({ params }: PageProps<"/transactions/[id]">) {
  const { id } = await params;
  const sb = await createClient();
  const { data: t } = await sb
    .from("transactions")
    .select("*, system:systems(id, name), stage:stages(name)")
    .eq("id", id)
    .maybeSingle();
  if (!t) notFound();
  const txn = t as Transaction & { system: { id: string; name: string } | null; stage: { name: string } | null };
  const { data: movesData } = await sb
    .from("stock_moves")
    .select("id, qty, unit_cost, role, item:items(id, name, sku, uom), location:locations(name)")
    .eq("transaction_id", id)
    .order("id");
  type M = {
    id: number;
    qty: number;
    unit_cost: number;
    role: string;
    item: { id: string; name: string; sku: string; uom: string } | null;
    location: { name: string } | null;
  };
  const moves = (movesData ?? []) as unknown as M[];
  const value = moves.reduce((s, m) => s + Math.abs(num(m.qty)) * num(m.unit_cost), 0);

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            Transaction #{txn.number} <Badge tone={TXN_TONE[txn.type]}>{TXN_LABELS[txn.type]}</Badge>
            {txn.reversed_by && <Badge tone="red">Reversed</Badge>}
          </span>
        }
        subtitle={`${fmtDate(txn.created_at)}${txn.created_by_email ? " · " + txn.created_by_email : ""}`}
        actions={
          <Link href="/transactions" className="btn-secondary">
            ← Ledger
          </Link>
        }
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card title="Lines" className="xl:col-span-2" bodyClass="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Item</th>
                <th>Location</th>
                <th></th>
                <th className="text-right!">Qty</th>
                <th className="text-right!">Rate</th>
              </tr>
            </thead>
            <tbody>
              {moves.map((m) => (
                <tr key={m.id}>
                  <td>
                    <Link href={`/items/${m.item?.id}`} className="text-indigo-700 hover:underline">
                      {m.item?.name}
                    </Link>{" "}
                    <span className="text-xs text-slate-400">{m.item?.sku}</span>
                  </td>
                  <td>{m.location?.name}</td>
                  <td className="text-xs text-slate-500">{ROLE_LABEL[m.role] ?? m.role}</td>
                  <td className={`num font-medium ${num(m.qty) < 0 ? "text-red-600" : "text-emerald-700"}`}>
                    {num(m.qty) > 0 ? "+" : ""}
                    {fmtQty(m.qty, 4)} {m.item?.uom}
                  </td>
                  <td className="num text-slate-500">{fmtMoney(m.unit_cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <div className="space-y-6">
          <Card title="Details">
            <dl className="space-y-2 text-sm">
              {txn.ref && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Reference</dt>
                  <dd className="font-medium">{txn.ref}</dd>
                </div>
              )}
              {txn.system && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">System</dt>
                  <dd>
                    <Link href={`/systems/${txn.system.id}`} className="text-indigo-700 hover:underline">
                      {txn.system.name}
                    </Link>
                    {txn.stage && ` › ${txn.stage.name}`}
                  </dd>
                </div>
              )}
              {txn.input_qty !== null && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Input / good output</dt>
                  <dd>
                    {fmtQty(txn.input_qty)} / {fmtQty(txn.output_qty)}
                    {num(txn.input_qty) > num(txn.output_qty) && (
                      <span className="text-amber-600">
                        {" "}
                        (scrap {fmtQty(num(txn.input_qty) - num(txn.output_qty))})
                      </span>
                    )}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Value moved</dt>
                <dd>{fmtMoney(value)}</dd>
              </div>
              {txn.note && <p className="rounded-lg bg-slate-50 p-2 text-slate-600">{txn.note}</p>}
              {txn.reverses && (
                <Link href={`/transactions/${txn.reverses}`} className="block text-indigo-700 hover:underline">
                  ← Original transaction
                </Link>
              )}
              {txn.reversed_by && (
                <Link href={`/transactions/${txn.reversed_by}`} className="block text-indigo-700 hover:underline">
                  View reversal →
                </Link>
              )}
            </dl>
          </Card>
          {!txn.reversed_by && txn.type !== "reversal" && (
            <Card title="Correct a mistake">
              <ActionForm action={reverseTransaction}>
                <input type="hidden" name="id" value={txn.id} />
                <input className="input" name="note" placeholder="Reason for reversal" />
                <SubmitButton className="btn-danger" confirm="Post an exact opposite transaction?">
                  Reverse transaction
                </SubmitButton>
              </ActionForm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
