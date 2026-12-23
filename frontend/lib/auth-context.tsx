"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { api } from "./api";
import type { Session } from "@supabase/supabase-js";

type BackendUser = { id: number; name: string; email: string };

type AuthContextType = {
  session: Session | null;
  backendUser: BackendUser | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  session: null, backendUser: null, loading: true, signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [backendUser, setBackendUser] = useState<BackendUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let lastToken: string | null | undefined;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      const token = next?.access_token ?? null;
      if (lastToken === token) return;
      lastToken = token;
      setSession(next);
      setBackendUser(null);
      setLoading(Boolean(token));
      if (!token) return;
      void api("/users/sync", { method: "POST" }, token).then(async response => {
        const user = response.ok ? await response.json() : null;
        if (active && lastToken === token) {
          setBackendUser(user);
          setLoading(false);
        }
      });
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    setBackendUser(null);
  }

  return (
    <AuthContext.Provider key={session?.user.id} value={{ session, backendUser, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);