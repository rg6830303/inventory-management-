import { CATEGORIES, type Item } from "@/lib/types";
import { Field } from "@/components/ui";

export function ItemFields({ item }: { item?: Partial<Item> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="SKU / code">
        <input className="input" name="sku" defaultValue={item?.sku} required placeholder="RM-YARN-30S" />
      </Field>
      <Field label="Name" className="sm:col-span-2">
        <input className="input" name="name" defaultValue={item?.name} required />
      </Field>
      <Field label="Category">
        <select className="input" name="category" defaultValue={item?.category ?? "raw"}>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Unit of measure" hint="pcs, kg, m, ltr, roll…">
        <input className="input" name="uom" defaultValue={item?.uom ?? "pcs"} list="uoms" />
        <datalist id="uoms">
          {["pcs", "kg", "g", "m", "cm", "ltr", "ml", "roll", "box", "set", "pair", "dozen"].map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
      </Field>
      <Field label="Reorder level" hint="Alert when total stock ≤ this">
        <input className="input" name="reorder_level" type="number" step="any" min="0" defaultValue={item?.reorder_level ?? 0} />
      </Field>
      <Field label="Unit cost">
        <input className="input" name="unit_cost" type="number" step="any" min="0" defaultValue={item?.unit_cost ?? 0} />
      </Field>
      <Field label="Sale price">
        <input className="input" name="sale_price" type="number" step="any" min="0" defaultValue={item?.sale_price ?? 0} />
      </Field>
      <Field label="Description / spec" className="sm:col-span-2 lg:col-span-4">
        <textarea className="input" name="description" rows={2} defaultValue={item?.description ?? ""} />
      </Field>
    </div>
  );
}
