"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { signIn, signUp } from "./actions";

export function LoginForm({ next, allowSignup }: { next: string; allowSignup: boolean }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  return (
    <div className="space-y-4">
      <ActionForm key={mode} action={mode === "in" ? signIn : signUp}>
        <input type="hidden" name="next" value={next} />
        <label className="block">
          <span className="label">Email</span>
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input
            className="input"
            name="password"
            type="password"
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            required
            minLength={mode === "up" ? 8 : undefined}
          />
        </label>
        <SubmitButton className="btn-primary w-full" pendingText="Please wait…">
          {mode === "in" ? "Sign in" : "Create account"}
        </SubmitButton>
      </ActionForm>
      {allowSignup && (
        <p className="text-center text-sm text-slate-500">
          {mode === "in" ? "No account yet? " : "Already registered? "}
          <button
            type="button"
            className="font-medium text-indigo-600 hover:underline"
            onClick={() => setMode(mode === "in" ? "up" : "in")}
          >
            {mode === "in" ? "Create one" : "Sign in"}
          </button>
        </p>
      )}
    </div>
  );
}
