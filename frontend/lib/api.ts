import { supabase } from "./supabase";

export async function api(path: string, options: RequestInit = {}, accessToken?: string) {
  const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  try {
    const token = accessToken ?? (await supabase.auth.getSession()).data.session?.access_token;
    if (!token) return Response.json({ detail: "Sign in again." }, { status: 401 });
    const headers = new Headers(options.headers);
    headers.set("Authorization", "Bearer " + token);
    const response = await fetch(base + path, {
      ...options, headers, cache: "no-store", redirect: "error",
      signal: options.signal ?? AbortSignal.timeout(20000),
    });
    if (response.ok) return response;
    const error = await response.json().catch(() => null);
    const detail = typeof error?.detail === "string" ? error.detail : "Check your entries and try again.";
    return Response.json({ detail }, { status: response.status });
  } catch {
    return Response.json({ detail: "Connection interrupted. Refresh to check your changes." }, { status: 503 });
  }
}

export function confirmTouch() {
  if (window.matchMedia("(prefers-reduced-motion: no-preference)").matches)
    navigator.vibrate?.(12);
}
