import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Not found</h1>
        <Link href="/" className="mt-4 inline-block text-indigo-600 hover:underline">
          Back to dashboard
        </Link>
      </div>
    </main>
  );
}
