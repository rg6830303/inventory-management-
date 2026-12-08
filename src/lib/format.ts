export function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function fmtQty(v: unknown, digits = 3): string {
  return num(v).toLocaleString("en-IN", { maximumFractionDigits: digits });
}

export function fmtMoney(v: unknown): string {
  return num(v).toLocaleString("en-IN", {
    style: "currency",
    currency: process.env.NEXT_PUBLIC_CURRENCY || "INR",
    maximumFractionDigits: 2,
  });
}

export function fmtDate(v: string | Date): string {
  const d = typeof v === "string" ? new Date(v) : v;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

/** Turn a Postgres / Supabase error into a readable message. */
export function errMsg(e: unknown): string {
  if (!e) return "Unknown error";
  if (typeof e === "string") return e;
  const anyE = e as { message?: string; details?: string; code?: string };
  if (anyE.code === "23505") return "A record with this value already exists (must be unique).";
  if (anyE.code === "23503")
    return "This record is in use elsewhere (stock history, stages or BOM) and cannot be deleted. Mark it inactive instead.";
  return anyE.message || "Unknown error";
}
