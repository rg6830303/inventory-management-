import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default function SetupPage() {
  if (isSupabaseConfigured()) redirect("/");
  return (
    <main className="mx-auto max-w-2xl p-8">
      <div className="card space-y-4 p-6 text-sm leading-6">
        <h1 className="text-xl font-semibold">Connect Supabase</h1>
        <p>This deployment has no Supabase credentials yet. To finish setup:</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Create a Supabase project and run <code>supabase/migrations/*.sql</code> (and optionally{" "}
            <code>supabase/seed.sql</code>) in the SQL editor.
          </li>
          <li>
            In Vercel → Project → Settings → Environment Variables add{" "}
            <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>.
          </li>
          <li>Redeploy.</li>
        </ol>
      </div>
    </main>
  );
}
