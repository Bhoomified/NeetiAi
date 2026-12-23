"use client";

import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function Nav() {
  const pathname = usePathname();
  const { session, backendUser, signOut } = useAuth();

  return (
    <nav className="sticky top-0 z-50 glass">
      <div className="max-w-6xl mx-auto px-6 sm:px-8 py-4 flex items-center justify-between">
        <a href="/" className="font-display text-xl italic text-forest">NeetiAi</a>
        <div className="hidden sm:flex items-center gap-6 text-sm font-medium text-ink-soft overflow-x-auto">
          <a href="/" className="hover:text-forest transition-colors duration-200 ease-out whitespace-nowrap">Home</a>
          <a href="/dashboard" className="hover:text-forest transition-colors duration-200 ease-out whitespace-nowrap">Dashboard</a>
          <a href="/budget" className="hover:text-forest transition-colors duration-200 ease-out whitespace-nowrap">Budget</a>
          <a href="/chat" className="hover:text-forest transition-colors duration-200 ease-out whitespace-nowrap">Chat</a>
          <a href="/investments" className="hover:text-forest transition-colors duration-200 ease-out whitespace-nowrap">Investments</a>
        </div>

        {session ? (
          <div className="flex items-center gap-3">
            <span className="text-sm text-ink-soft hidden sm:inline">
              Hey, {backendUser?.name?.split(" ")[0] || "there"}
            </span>
            <button
              onClick={signOut}
              className="text-sm font-semibold px-5 py-2 rounded-full bg-forest text-white hover:bg-ink transition-colors duration-200 ease-out"
            >
              Log out
            </button>
          </div>
        ) : (
          <a
            href="/login"
            className="text-sm font-semibold px-5 py-2 rounded-full bg-forest text-white hover:bg-ink transition-colors duration-200 ease-out whitespace-nowrap"
          >
            Log in
          </a>
        )}
      </div>

      <div className="flex sm:hidden items-center justify-evenly text-xs font-medium border-t border-hairline">
        {["Dashboard","Budget","Chat","Investments"].map(label => {
          const href = "/" + label.toLowerCase();
          return <a key={href} href={href} aria-current={href === pathname ? "page" : undefined}
            className="py-3.5 px-1 border-b-2 border-transparent aria-[current=page]:border-forest aria-[current=page]:font-bold">
            {label}
          </a>;
        })}
      </div>
    </nav>
  );
}
