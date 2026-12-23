"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { session, loading, backendUser, signOut } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) router.push("/login");
  }, [loading, session, router]);

  if (loading) {
    return <div className="min-h-screen bg-paper flex items-center justify-center text-ink-soft">Loading…</div>;
  }
  if (!session) return null;

  if (!backendUser) return (
    <main className="min-h-screen grid place-content-center gap-5 text-center p-6">
      <h1 className="font-display text-3xl">We couldn’t load your account</h1>
      <p role="alert">Check your connection or try your original sign-in method.</p>
      <button onClick={() => location.reload()}>Retry</button>
      <button onClick={signOut}>Sign out</button>
    </main>
  );
  return <>{children}</>;
}