import Link from "next/link";
import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/components/ui";
import { getItems, getLocations, getStockLevels, levelMap } from "@/lib/data";
import { CATEGORIES } from "@/lib/types";

export const metadata: Metadata = { title: "Items" };

const CAT_TONES: Record<string, string> = {
  "Raw material": "bg-sky-50 text-sky-700",
  Consumable: "bg-violet-50 text-violet-700",
  Packaging: "bg-amber-50 text-amber-700",
  "Work in progress": "bg-indigo-50 text-indigo-700",
  "Finished good": "bg-emerald-50 text-emerald-700",
};

export default async function ItemsPage() {
  const [items, locations, levels] = await Promise.all([getItems(), getLocations(), getStockLevels()]);
  const lm = levelMap(levels);
  const catLabel = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]));

  const rows = items.map((i) => {
    const where = locations
      .filter((l) => lm.get(i.id, l.id) !== 0)
      .map((l) => l.name)
      .join(", ");
    return {
      id: i.id,
      href: `/items/${i.id}`,
      sku: i.sku,
      name: i.name,
      category: catLabel[i.category],
      uom: i.uom,
      total_qty: i.total_qty,
      reorder_level: i.reorder_level,
      unit_cost: i.unit_cost,
      stock_value: i.stock_value,
      where,
      status: !i.active ? "Inactive" : i.is_low ? "Low stock" : "OK",
      is_low: i.is_low,
    };
  });

  return (
    <>
      <PageHeader
        title="Items"
        subtitle="Raw materials, consumables, packaging, WIP and finished goods"
        actions={
          <Link href="/items/new" className="btn-primary">
            + New item
          </Link>
        }
      />
      <DataTable
        exportName="items"
        hrefKey="href"
        searchKeys={["sku", "name", "where"]}
        columns={[
          { key: "sku", label: "SKU" },
          { key: "name", label: "Name" },
          { key: "category", label: "Category", type: "badge", tones: CAT_TONES },
          { key: "uom", label: "UOM" },
          { key: "total_qty", label: "On hand", type: "qty", flagKey: "is_low" },
          { key: "reorder_level", label: "Reorder lvl", type: "qty", dimZero: true },
          { key: "unit_cost", label: "Unit cost", type: "money" },
          { key: "stock_value", label: "Value", type: "money", total: true },
          { key: "where", label: "Located in" },
          {
            key: "status",
            label: "Status",
            type: "badge",
            tones: { "Low stock": "bg-red-50 text-red-700", OK: "bg-emerald-50 text-emerald-700" },
          },
        ]}
        rows={rows}
        filters={[
          {
            key: "category",
            label: "categories",
            options: CATEGORIES.map((c) => ({ value: c.label, label: c.label })),
          },
        ]}
        toggles={[{ key: "is_low", label: "Low stock only" }]}
      />
    </>
  );
}
