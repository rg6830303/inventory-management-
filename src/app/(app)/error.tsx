"use client";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mx-auto max-w-xl p-6">
      <h2 className="text-lg font-semibold text-red-700">Something went wrong</h2>
      <p className="mt-2 text-sm text-slate-600">{error.message}</p>
      <p className="mt-2 text-xs text-slate-500">
        If this mentions a missing table or function, run the SQL in <code>supabase/migrations</code> on your Supabase
        project.
      </p>
      <button className="btn-primary mt-4" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
