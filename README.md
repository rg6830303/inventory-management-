# Factory Inventory — manufacturing inventory management

Inventory system for manufacturers that turn raw materials into finished goods through
multi-step processes, and that may also sell raw items directly.

Built with **Next.js 16 (App Router, Server Actions)** + **Supabase (Postgres, Auth, RLS)**.
Deploys to **Vercel**.

## Concepts

| Concept | Meaning | Example |
|---|---|---|
| **Item** | Anything stocked: raw material, consumable, packaging, WIP, finished good | Cotton yarn, dye, poly bag, *Banyan Underwear* |
| **Location / bucket** | Where stock sits | Raw Material Store, *Banyan – Colour & Printing*, Finished Goods |
| **Manufacturing system** | A production line | *Banyan Underwear* |
| **Process (stage)** | Ordered step in a system with its own bucket, output item and bill of materials | WIP → Colour & Printing → Cutting & Stitching → Packaging → Finished Goods |
| **Stage inputs (BOM)** | Raw goods consumed **per unit** processed in that step | Cutting & Stitching: 18 m thread, 0.75 m elastic, 1 label |
| **Transaction** | Immutable stock event made of signed ledger lines | Receipt, Sale, Transfer, Stock count, Production run, Reversal |

### Production run
Running a process for **N** units, in one database transaction:

1. takes N units of the previous step's output from the previous bucket,
2. consumes `qty_per_unit × N` of each BOM item from the chosen raw-material store
   (you can enter actual consumption instead),
3. adds the good output units to this step's bucket (input − output = rejects/scrap).

Stock can't go negative (configurable). Mistakes are corrected by **reversal**, so the
ledger stays auditable.

### Features
- Any number of manufacturing systems, each with any number of named processes and materials
- Live **stock matrix**: every item × every store and process bucket, with search, filters and CSV export
- Dashboard: stock value, WIP per process, reorder alerts, recent activity
- Receipts/purchases (update latest cost), direct sales of any item, transfers, write-offs, physical counts
- Material requirement planner: "to make 1000 units I need…" with shortages
- "Max possible now" for each process based on bucket and store stock
- Per-item history, where it's stored, and which processes use it
- **Invite-only logins**: no public sign-up. Admins create staff/admin accounts on the Users page;
  only accounts listed in `members` get any data access (even a direct Supabase sign-up API call gets nothing)
- Email/password auth with Supabase; Row Level Security on every table; stock writes only through
  `SECURITY DEFINER` Postgres functions (`post_transaction`, `run_stage`, `reverse_transaction`)
  serialized with an advisory lock

## Setup

### 1. Supabase
1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run `supabase/migrations/20261208000000_init.sql`.
3. Optional demo data: run `supabase/seed.sql` (Banyan Underwear line with opening stock).
   Or use the CLI: `supabase link --project-ref <ref> && supabase db push`.
4. Run `supabase/migrations/20261208010000_members.sql`, then create the first admin: create a user in
   **Authentication → Users** and run
   `insert into public.members(user_id, email, role) select id, email, 'admin' from auth.users where email = '<you>';`
   Optionally also turn off "Allow new users to sign up" in **Authentication → Sign In / Providers**.
5. **Authentication → URL Configuration**: set Site URL to your Vercel domain.

### 2. Local development
```bash
cp .env.example .env.local   # fill in URL + publishable key
npm install
npm run dev
```

### 3. Deploy to Vercel
1. Import the GitHub repo in Vercel (framework preset: Next.js, production branch: `main`).
2. Add environment variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   and `SUPABASE_SECRET_KEY` (server-only, for the Users page); optionally `NEXT_PUBLIC_CURRENCY`.
3. Deploy. Without the variables, the app shows a `/setup` page instead of failing.

## Project layout
```
supabase/migrations/   schema, views, RLS, stock functions
supabase/seed.sql      demo data
src/proxy.ts           session refresh + auth redirect (Next 16 proxy)
src/lib/               supabase clients, data loaders, types
src/app/(app)/         dashboard, stock, items, systems, transactions, locations, settings
src/components/        UI, data table, stage editor, production run form, planner
```

## References
Data model draws on open-source manufacturing systems:
[ERPNext](https://github.com/frappe/erpnext) (Item / Warehouse / BOM / Work Order / Stock Ledger, WIP warehouses),
[Odoo MRP](https://www.odoo.com/app/manufacturing), [FilaOps](https://github.com/Blb3D/filaops)
and [Craftplan](https://github.com/puemos/craftplan).
