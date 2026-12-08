"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { signIn } from "./actions";

export function LoginForm({ next }: { next: string }) {
  return (
    <div className="space-y-4">
      <ActionForm action={signIn}>
        <input type="hidden" name="next" value={next} />
        <label className="block">
          <span className="label">Email</span>
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input className="input" name="password" type="password" autoComplete="current-password" required />
        </label>
        <SubmitButton className="btn-primary w-full" pendingText="Signing in…">
          Sign in
        </SubmitButton>
      </ActionForm>
      <p className="text-center text-xs text-slate-500">
        Access is by invitation. Ask your administrator for a login.
      </p>
    </div>
  );
}
