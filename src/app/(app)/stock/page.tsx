import type { Metadata } from "next";
import { DataTable, type Column } from "@/components/data-table";
import { PageHeader } from "@/components/ui";
import { getItems, getLocations, getStockLevels, levelMap } from "@/lib/data";
import { CATEGORIES } from "@/lib/types";

export const metadata: Metadata = { title: "Stock matrix" };

export default async function StockPage({ searchParams }: PageProps<"/stock">) {
  const sp = await searchParams;
  const showEmptyLocations = sp.all === "1";
  const [items, locations, levels] = await Promise.all([getItems(), getLocations(), getStockLevels()]);
  const lm = levelMap(levels);
  const usedLocs = showEmptyLocations
    ? locations
    : locations.filter((l) => levels.some((x) => x.location_id === l.id));
  const catLabel = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]));

  const columns: Column[] = [
    { key: "name", label: "Item", sticky: true },
    { key: "sku", label: "SKU" },
    { key: "category", label: "Category" },
    { key: "uom", label: "UOM" },
    ...usedLocs.map((l) => ({ key: `loc_${l.id}`, label: l.name, type: "qty" as const, dimZero: true })),
    { key: "total", label: "Total", type: "qty", flagKey: "is_low" },
    { key: "reorder", label: "Reorder lvl", type: "qty", dimZero: true },
    { key: "value", label: "Value", type: "money", total: true },
  ];

  const rows = items.map((i) => {
    const r: Record<string, string | number | boolean | null> = {
      id: i.id,
      href: `/items/${i.id}`,
      name: i.name,
      sku: i.sku,
      category: catLabel[i.category],
      uom: i.uom,
      total: i.total_qty,
      reorder: i.reorder_level,
      value: i.stock_value,
      is_low: i.is_low,
      has_stock: i.total_qty !== 0,
    };
    for (const l of usedLocs) r[`loc_${l.id}`] = lm.get(i.id, l.id);
    return r;
  });

  return (
    <>
      <PageHeader
        title="Stock matrix"
        subtitle="Every item × every store / process bucket, from the live ledger"
        actions={
          <a href={showEmptyLocations ? "/stock" : "/stock?all=1"} className="btn-secondary">
            {showEmptyLocations ? "Hide empty locations" : "Show all locations"}
          </a>
        }
      />
      <DataTable
        exportName="stock-matrix"
        hrefKey="href"
        searchKeys={["name", "sku"]}
        columns={columns}
        rows={rows}
        filters={[
          { key: "category", label: "categories", options: CATEGORIES.map((c) => ({ value: c.label, label: c.label })) },
        ]}
        toggles={[
          { key: "has_stock", label: "In stock only" },
          { key: "is_low", label: "Low stock only" },
        ]}
      />
    </>
  );
}
