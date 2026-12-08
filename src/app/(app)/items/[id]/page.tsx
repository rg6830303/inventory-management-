import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ItemFields } from "@/components/item-fields";
import { Badge, Card, Empty, PageHeader, TXN_TONE } from "@/components/ui";
import { getItem, getLocations } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { fmtDate, fmtMoney, fmtQty, num } from "@/lib/format";
import { TXN_LABELS, type TxnType } from "@/lib/types";
import { deleteItem, updateItem } from "../actions";

export default async function ItemPage({ params }: PageProps<"/items/[id]">) {
  const { id } = await params;
  const item = await getItem(id);
  if (!item) notFound();
  const sb = await createClient();
  const [locations, levelsRes, movesRes, usedRes] = await Promise.all([
    getLocations(),
    sb.from("stock_levels").select("*").eq("item_id", id),
    sb
      .from("stock_moves")
      .select("id, qty, role, location_id, created_at, transaction:transactions(id, number, type, ref)")
      .eq("item_id", id)
      .order("id", { ascending: false })
      .limit(50),
    sb
      .from("stage_inputs")
      .select("qty_per_unit, stage:stages(id, name, system:systems(id, name))")
      .eq("item_id", id),
  ]);
  const locName = Object.fromEntries(locations.map((l) => [l.id, l.name]));
  const levels = (levelsRes.data ?? []) as { location_id: string; qty: number }[];
  const total = levels.reduce((s, l) => s + num(l.qty), 0);
  type MoveRow = {
    id: number;
    qty: number;
    role: string;
    location_id: string;
    created_at: string;
    transaction: { id: string; number: number; type: TxnType; ref: string | null } | null;
  };
  const moves = (movesRes.data ?? []) as unknown as MoveRow[];
  type UsedRow = {
    qty_per_unit: number;
    stage: { id: string; name: string; system: { id: string; name: string } | null } | null;
  };
  const usedIn = (usedRes.data ?? []) as unknown as UsedRow[];

  return (
    <>
      <PageHeader
        title={
          <span>
            {item.name} <span className="text-base font-normal text-slate-400">{item.sku}</span>
          </span>
        }
        subtitle={
          <>
            On hand: <b className="text-slate-800">{fmtQty(total)} {item.uom}</b> · Value{" "}
            {fmtMoney(total * num(item.unit_cost))}
            {!item.active && " · Inactive"}
          </>
        }
        actions={
          <>
            <Link href={`/transactions/new?type=receipt&item=${id}`} className="btn-secondary">
              Receive
            </Link>
            <Link href={`/transactions/new?type=sale&item=${id}`} className="btn-secondary">
              Sell
            </Link>
            <Link href={`/transactions/new?type=adjustment&item=${id}`} className="btn-secondary">
              Count
            </Link>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title="Details">
            <ActionForm action={updateItem}>
              <input type="hidden" name="id" value={item.id} />
              <ItemFields item={item} />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="active" defaultChecked={item.active} /> Active
                </label>
                <SubmitButton>Save changes</SubmitButton>
              </div>
            </ActionForm>
          </Card>
          <Card title="Recent movements" bodyClass="overflow-x-auto">
            {moves.length === 0 ? (
              <div className="p-4">
                <Empty>No stock movements yet.</Empty>
              </div>
            ) : (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Txn</th>
                    <th>Type</th>
                    <th>Location</th>
                    <th className="text-right!">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {moves.map((m) => (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap text-slate-500">{fmtDate(m.created_at)}</td>
                      <td>
                        {m.transaction && (
                          <Link className="text-indigo-700 hover:underline" href={`/transactions/${m.transaction.id}`}>
                            #{m.transaction.number}
                          </Link>
                        )}
                      </td>
                      <td>
                        {m.transaction && (
                          <Badge tone={TXN_TONE[m.transaction.type]}>{TXN_LABELS[m.transaction.type]}</Badge>
                        )}
                      </td>
                      <td>{locName[m.location_id]}</td>
                      <td className={`num font-medium ${num(m.qty) < 0 ? "text-red-600" : "text-emerald-700"}`}>
                        {num(m.qty) > 0 ? "+" : ""}
                        {fmtQty(m.qty)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Stock by location" bodyClass="">
            {levels.length === 0 ? (
              <div className="p-4 text-sm text-slate-500">No stock anywhere.</div>
            ) : (
              <table className="tbl">
                <tbody>
                  {levels.map((l) => (
                    <tr key={l.location_id}>
                      <td>{locName[l.location_id]}</td>
                      <td className="num font-medium">
                        {fmtQty(l.qty)} {item.uom}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <Card title="Used in processes" bodyClass="">
            {usedIn.length === 0 ? (
              <div className="p-4 text-sm text-slate-500">Not used in any process BOM.</div>
            ) : (
              <table className="tbl">
                <tbody>
                  {usedIn.map((u, i) => (
                    <tr key={i}>
                      <td>
                        <Link className="text-indigo-700 hover:underline" href={`/systems/${u.stage?.system?.id}`}>
                          {u.stage?.system?.name}
                        </Link>
                        <div className="text-xs text-slate-500">{u.stage?.name}</div>
                      </td>
                      <td className="num">
                        {fmtQty(u.qty_per_unit, 6)} {item.uom}/unit
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <Card title="Danger zone">
            <ActionForm action={deleteItem}>
              <input type="hidden" name="id" value={item.id} />
              <p className="text-xs text-slate-500">
                Items with stock history or used in a BOM cannot be deleted — untick Active instead.
              </p>
              <SubmitButton className="btn-danger" confirm={`Delete ${item.name}?`}>
                Delete item
              </SubmitButton>
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
