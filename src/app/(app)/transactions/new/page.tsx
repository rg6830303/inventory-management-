import type { Metadata } from "next";
import { TransactionForm } from "@/components/transaction-form";
import { Card, PageHeader } from "@/components/ui";
import { getItems, getLocations, getStockLevels } from "@/lib/data";

export const metadata: Metadata = { title: "Record movement" };

const TYPES = ["receipt", "sale", "issue", "transfer", "adjustment"] as const;

export default async function NewTransactionPage({ searchParams }: PageProps<"/transactions/new">) {
  const sp = await searchParams;
  const [items, locations, levels] = await Promise.all([getItems(), getLocations(), getStockLevels()]);
  const type = TYPES.find((t) => t === sp.type) ?? "receipt";
  const levelObj = Object.fromEntries(levels.map((l) => [`${l.item_id}|${l.location_id}`, l.qty]));

  return (
    <>
      <PageHeader
        title="Record stock movement"
        subtitle="Purchases, direct sales, transfers between buckets, write-offs and physical counts. Production runs are recorded from a manufacturing system."
      />
      <Card>
        <TransactionForm
          items={items
            .filter((i) => i.active)
            .map((i) => ({
              id: i.id,
              name: i.name,
              sku: i.sku,
              uom: i.uom,
              unit_cost: i.unit_cost,
              sale_price: i.sale_price,
            }))}
          locations={locations.map((l) => ({ id: l.id, name: l.name, kind: l.kind }))}
          levels={levelObj}
          defaultType={type}
          defaultItem={typeof sp.item === "string" ? sp.item : undefined}
          defaultLocation={typeof sp.location === "string" ? sp.location : undefined}
        />
      </Card>
    </>
  );
}
