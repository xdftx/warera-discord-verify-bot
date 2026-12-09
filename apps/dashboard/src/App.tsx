import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ThemeToggle } from "./components/ThemeToggle";
import { clearSession, getSession } from "./lib/auth";

export function App({ children }: { children: ReactNode }) {
  return (
    <div dir="rtl" lang="ar" className="flex min-h-dvh flex-col">
      <TopBar />

      <main className="flex-1">{children}</main>

      <footer className="mt-auto border-t border-border px-4 py-5 text-center text-xs text-text-faint">
        بوابة إدارة الحزب في WarEra
      </footer>
    </div>
  );
}

function TopBar() {
  const navigate = useNavigate();
  const session = getSession();

  const logout = () => {
    clearSession();
    navigate("/", { replace: true });
  };

  return (
    <header className="sticky top-0 z-10 border-b border-border bg-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/" className="text-right">
          <div className="label text-accent">WarEra</div>
          <div className="bracket-heading text-sm text-text">
            إدارة الحزب
          </div>
        </Link>

        <div className="flex items-center gap-4">
          {session && (
            <>
              <Link to="/servers" className="label hover:text-text">
                لوحة التحكم
              </Link>

              <button
                type="button"
                onClick={logout}
                className="label hover:text-loss"
              >
                تسجيل الخروج
              </button>
            </>
          )}

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
