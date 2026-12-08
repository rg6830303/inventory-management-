import Link from "next/link";
import { Badge, Card, Empty, PageHeader, Stat, TXN_TONE } from "@/components/ui";
import { getAllStages, getItems, getStockLevels, getSystems, levelMap } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, fmtMoney, fmtQty } from "@/lib/format";
import { TXN_LABELS, type Transaction } from "@/lib/types";

export default async function Dashboard() {
  const sb = await createClient();
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  const [items, levels, systems, stages, recentRes, todayRes] = await Promise.all([
    getItems(),
    getStockLevels(),
    getSystems(),
    getAllStages(),
    sb.from("transactions").select("*").order("created_at", { ascending: false }).limit(10),
    sb.from("transactions").select("id", { count: "exact", head: true }).gte("created_at", since.toISOString()),
  ]);
  const lm = levelMap(levels);
  const recent = (recentRes.data ?? []) as Transaction[];
  const low = items.filter((i) => i.active && i.is_low);
  const value = items.reduce((s, i) => s + i.stock_value, 0);
  const byCat = (c: string) => items.filter((i) => i.category === c).reduce((s, i) => s + i.stock_value, 0);
  const item = Object.fromEntries(items.map((i) => [i.id, i]));

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Live view of raw materials, work in progress and finished goods"
        actions={
          <>
            <Link href="/transactions/new?type=receipt" className="btn-secondary">
              + Receive stock
            </Link>
            <Link href="/transactions/new?type=sale" className="btn-secondary">
              + Sale
            </Link>
            <Link href="/systems" className="btn-primary">
              ▶ Production run
            </Link>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Stock value" value={fmtMoney(value)} hint={`${items.length} items`} href="/stock" />
        <Stat
          label="Raw + packaging value"
          value={fmtMoney(byCat("raw") + byCat("consumable") + byCat("packaging"))}
          hint={`WIP ${fmtMoney(byCat("wip"))} · FG ${fmtMoney(byCat("finished"))}`}
        />
        <Stat
          label="Low stock items"
          value={low.length}
          tone={low.length ? "red" : "default"}
          hint="At or below reorder level"
          href="/items"
        />
        <Stat label="Transactions today" value={todayRes.count ?? 0} href="/transactions" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title="Work in progress by system" actions={<Link href="/systems" className="text-xs text-indigo-600">All systems →</Link>}>
            {systems.length === 0 ? (
              <Empty>
                No manufacturing systems yet. <Link href="/systems" className="text-indigo-600">Create one</Link>.
              </Empty>
            ) : (
              <div className="space-y-5">
                {systems.map((s) => {
                  const st = stages.filter((x) => x.system_id === s.id);
                  return (
                    <div key={s.id}>
                      <Link href={`/systems/${s.id}`} className="text-sm font-semibold hover:text-indigo-700">
                        {s.name}
                      </Link>
                      <div className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(st.length, 1)}, minmax(0, 1fr))` }}>
                        {st.map((x) => {
                          const out = x.output_item_id ? item[x.output_item_id] : null;
                          return (
                            <div key={x.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                              <div className="truncate text-xs text-slate-500">{x.name}</div>
                              <div className="text-lg font-semibold tabular-nums">
                                {out ? fmtQty(lm.get(out.id, x.location_id)) : "—"}
                              </div>
                              <div className="text-xs text-slate-400">{out?.uom}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
          <Card title="Recent transactions" bodyClass="overflow-x-auto" actions={<Link href="/transactions" className="text-xs text-indigo-600">Ledger →</Link>}>
            {recent.length === 0 ? (
              <div className="p-4">
                <Empty>No transactions yet.</Empty>
              </div>
            ) : (
              <table className="tbl">
                <tbody>
                  {recent.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <Link href={`/transactions/${t.id}`} className="text-indigo-700 hover:underline">
                          #{t.number}
                        </Link>
                      </td>
                      <td>
                        <Badge tone={TXN_TONE[t.type]}>{TXN_LABELS[t.type]}</Badge>
                      </td>
                      <td className="text-slate-600">{t.ref}</td>
                      <td className="text-right whitespace-nowrap text-slate-500">{fmtDate(t.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <Card title="Reorder alerts" bodyClass="">
          {low.length === 0 ? (
            <div className="p-4 text-sm text-emerald-700">All items above reorder level.</div>
          ) : (
            <table className="tbl">
              <tbody>
                {low.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <Link href={`/items/${i.id}`} className="font-medium text-slate-800 hover:text-indigo-700">
                        {i.name}
                      </Link>
                      <div className="text-xs text-slate-400">{i.sku}</div>
                    </td>
                    <td className="num">
                      <span className="font-semibold text-red-600">{fmtQty(i.total_qty)}</span>
                      <div className="text-xs text-slate-400">
                        min {fmtQty(i.reorder_level)} {i.uom}
                      </div>
                    </td>
                    <td>
                      <Link href={`/transactions/new?type=receipt&item=${i.id}`} className="btn-secondary btn-sm">
                        Receive
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}
