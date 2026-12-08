import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/";
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 to-indigo-50 p-4">
      <div className="card w-full max-w-sm p-6">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">
            FI
          </div>
          <h1 className="text-xl font-semibold">Factory Inventory</h1>
          <p className="text-sm text-slate-500">Raw materials → processes → finished goods</p>
        </div>
        <LoginForm next={next} allowSignup={process.env.NEXT_PUBLIC_ALLOW_SIGNUP !== "false"} />
      </div>
    </main>
  );
}
