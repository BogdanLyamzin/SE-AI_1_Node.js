"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookUser,
  ChevronRight,
  LogOut,
  MessageCircle,
  Sprout,
} from "lucide-react";
import { useAuth } from "./auth-provider";
import { Avatar, Brand, ErrorMessage, Spinner } from "./ui";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, error, reload, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user && !error) router.replace("/login");
  }, [user, loading, error, router]);

  if (loading)
    return (
      <div className="full-state">
        <Brand />
        <Spinner label="Відкриваємо ваш простір…" />
      </div>
    );
  if (error && !user)
    return (
      <div className="full-state">
        <Brand />
        <ErrorMessage>{error}</ErrorMessage>
        <button className="button primary" onClick={() => void reload()}>
          Спробувати ще раз
        </button>
        <Link href="/login" className="text-link">
          До входу
        </Link>
      </div>
    );
  if (!user)
    return (
      <div className="full-state">
        <Spinner />
      </div>
    );

  return (
    <div className="app-layout">
      <a className="skip-link" href="#main-content">
        До вмісту
      </a>
      <aside className="sidebar">
        <Link href="/contacts" aria-label="Коло — контакти">
          <Brand />
        </Link>
        <span className="workspace-label">Ваш особистий простір</span>
        <span className="nav-caption">ЗАЛИШАЙТЕСЯ НА ЗВ’ЯЗКУ</span>
        <nav aria-label="Головна навігація">
          <Link
            href="/contacts"
            className={`nav-item ${pathname.startsWith("/contacts") ? "active" : ""}`}
            aria-current={pathname.startsWith("/contacts") ? "page" : undefined}
          >
            <BookUser size={21} />
            Мої контакти
            <ChevronRight size={16} />
          </Link>
          <Link
            href="/chat"
            className={`nav-item ${pathname === "/chat" ? "active" : ""}`}
            aria-current={pathname === "/chat" ? "page" : undefined}
          >
            <MessageCircle size={21} />
            Спільний чат
            <ChevronRight size={16} />
          </Link>
        </nav>
        <div className="sidebar-note">
          <Sprout size={38} strokeWidth={1.4} />
          <h3>
            Люди, з якими
            <br />
            хочеться бути поруч.
          </h3>
          <p>Зберігайте контакти та знаходьте час для спілкування.</p>
        </div>
        <div className="sidebar-bottom">
          <div className="profile">
            <Avatar name={user.name || user.username} />
            <div>
              <strong>{user.name || user.username}</strong>
              <span>@{user.username}</span>
            </div>
          </div>
          <button
            className="logout-button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await logout();
              router.replace("/login");
              setBusy(false);
            }}
          >
            <LogOut size={18} />
            {busy ? "Виходимо…" : "Вийти з акаунта"}
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span>
            Особистий простір
            <ChevronRight size={15} />
            <strong>
              {pathname === "/chat" ? "Спільний чат" : "Контакти"}
            </strong>
          </span>
          <span className="topbar-note">Більше уваги важливим людям</span>
        </header>
        <main id="main-content" className="main-content">
          {children}
        </main>
        <footer className="app-footer">
          <span>Тримайте своє коло поруч.</span>
          <span>Коло · контакти та спілкування</span>
        </footer>
      </div>
    </div>
  );
}
