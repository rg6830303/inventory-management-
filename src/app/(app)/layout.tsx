import { Nav, MobileNav } from "@/components/nav";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/data";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const sb = await createClient();
  const [{ data }, settings] = await Promise.all([sb.auth.getClaims(), getSettings()]);
  const email = (data?.claims?.email as string | undefined) ?? "";

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-slate-900 p-4 lg:flex">
        <div className="mb-6 flex items-center gap-3 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white">
            FI
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-white">{settings.company_name}</div>
            <div className="text-xs text-slate-400">Factory Inventory</div>
          </div>
        </div>
        <Nav />
        <div className="mt-auto border-t border-slate-800 pt-4">
          <div className="truncate px-2 text-xs text-slate-400">{email}</div>
          <form action="/auth/signout" method="post" className="mt-2 px-2">
            <button className="text-xs text-slate-300 hover:text-white">Sign out</button>
          </form>
        </div>
      </aside>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
        <span className="font-semibold">{settings.company_name}</span>
        <div className="flex items-center gap-2">
          <MobileNav />
          <form action="/auth/signout" method="post">
            <button className="btn-secondary btn-sm">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
