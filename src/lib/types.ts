export type ItemCategory = "raw" | "consumable" | "packaging" | "wip" | "finished" | "other";
export type LocationKind = "store" | "stage" | "finished" | "other";
export type TxnType =
  | "receipt"
  | "sale"
  | "issue"
  | "transfer"
  | "adjustment"
  | "production"
  | "reversal";

export const CATEGORIES: { value: ItemCategory; label: string }[] = [
  { value: "raw", label: "Raw material" },
  { value: "consumable", label: "Consumable" },
  { value: "packaging", label: "Packaging" },
  { value: "wip", label: "Work in progress" },
  { value: "finished", label: "Finished good" },
  { value: "other", label: "Other" },
];

export const LOCATION_KINDS: { value: LocationKind; label: string }[] = [
  { value: "store", label: "Store / warehouse" },
  { value: "stage", label: "Process bucket" },
  { value: "finished", label: "Finished goods" },
  { value: "other", label: "Other" },
];

export const TXN_LABELS: Record<TxnType, string> = {
  receipt: "Receipt / Purchase",
  sale: "Sale / Dispatch",
  issue: "Issue / Consume",
  transfer: "Transfer",
  adjustment: "Stock count",
  production: "Production run",
  reversal: "Reversal",
};

export interface Item {
  id: string;
  sku: string;
  name: string;
  category: ItemCategory;
  uom: string;
  reorder_level: number;
  unit_cost: number;
  sale_price: number;
  description: string | null;
  active: boolean;
}

export interface ItemStock extends Item {
  total_qty: number;
  stock_value: number;
  is_low: boolean;
}

export interface Location {
  id: string;
  name: string;
  kind: LocationKind;
  system_id: string | null;
  description: string | null;
  active: boolean;
}

export interface System {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  created_at: string;
}

export interface Stage {
  id: string;
  system_id: string;
  seq: number;
  name: string;
  description: string | null;
  output_item_id: string | null;
  location_id: string;
  created_at: string;
}

export interface StageInput {
  id: string;
  stage_id: string;
  item_id: string;
  qty_per_unit: number;
  note: string | null;
}

export interface StockLevel {
  item_id: string;
  location_id: string;
  qty: number;
}

export interface Transaction {
  id: string;
  number: number;
  type: TxnType;
  ref: string | null;
  note: string | null;
  system_id: string | null;
  stage_id: string | null;
  input_qty: number | null;
  output_qty: number | null;
  reversed_by: string | null;
  reverses: string | null;
  created_by_email: string | null;
  created_at: string;
}

export interface StockMove {
  id: number;
  transaction_id: string;
  item_id: string;
  location_id: string;
  qty: number;
  unit_cost: number;
  role: string;
  created_at: string;
}

export type ActionState = { error?: string; ok?: string } | undefined;
