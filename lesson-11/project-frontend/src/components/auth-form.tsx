"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookUser,
  Eye,
  EyeOff,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { api, messageOf } from "@/lib/api";
import { useAuth } from "./auth-provider";
import { Brand, ErrorMessage, Spinner } from "./ui";

export function AuthForm({ register = false }: { register?: boolean }) {
  const { login, user, loading, notice, notify } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!loading && user) router.replace("/contacts");
  }, [loading, user, router]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(null);
    setBusy(true);
    try {
      const email = String(data.get("email")).trim();
      const password = String(data.get("password"));
      if (register) {
        const username = String(data.get("username")).trim();
        const name = String(data.get("name")).trim();
        if (username.length < 3 || name.length < 2)
          throw new Error("Перевірте ім’я та ім’я користувача.");
        await api.register({ username, name, email, password });
        notify("Акаунт створено. Увійдіть за допомогою своєї пошти та пароля.");
        router.replace("/login");
      } else {
        await login({ email, password });
        router.replace("/contacts");
      }
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  if (loading || user)
    return (
      <div className="full-state">
        <Brand />
        <Spinner />
      </div>
    );
  return (
    <div className="auth-layout">
      <section className="auth-story">
        <Brand />
        <div className="auth-story-copy">
          <span className="eyebrow">ВАШІ ЛЮДИ. ВАШ ПРОСТІР.</span>
          <h1>
            Хороші зв’язки
            <br />
            починаються
            <br />з уваги<span>.</span>
          </h1>
          <p>
            Усі важливі контакти та живе спілкування — в одному затишному колі.
          </p>
          <div className="auth-art" aria-hidden="true">
            <div className="art-orbit" />
            <div className="art-card">
              <BookUser size={34} />
              <span>Завжди поруч</span>
              <div className="art-lines" />
            </div>
            <div className="art-bubble">
              <MessageCircle size={32} />
            </div>
            <div className="art-small">Привіт! 👋</div>
          </div>
        </div>
        <span className="auth-story-footer">
          Менше пошуків. Більше спілкування.
        </span>
      </section>
      <section className="auth-form-section">
        <div className="auth-switch">
          {register ? "Уже маєте акаунт?" : "Ще не з нами?"}{" "}
          <Link href={register ? "/login" : "/register"}>
            {register ? "Увійти" : "Створити акаунт"}
          </Link>
        </div>
        <div className="auth-form-wrap">
          <span className="auth-form-icon">
            <ShieldCheck size={27} />
          </span>
          <h2>{register ? "Створіть своє коло" : "Раді бачити вас"}</h2>
          <p>
            {register
              ? "Декілька деталей — і можна починати."
              : "Увійдіть, щоб бути ближче до своїх людей."}
          </p>
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
          <form className="form-fields auth-form" onSubmit={submit}>
            {register && (
              <>
                <label className="field">
                  <span>Ім’я користувача</span>
                  <input
                    name="username"
                    autoComplete="username"
                    minLength={3}
                    maxLength={30}
                    required
                    placeholder="Від 3 до 30 символів"
                  />
                </label>
                <label className="field">
                  <span>Ваше ім’я</span>
                  <input
                    name="name"
                    autoComplete="name"
                    minLength={2}
                    maxLength={50}
                    required
                    placeholder="Як до вас звертатися?"
                  />
                </label>
              </>
            )}
            <label className="field">
              <span>Електронна пошта</span>
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
              />
            </label>
            <label className="field">
              <span>Пароль</span>
              <span className="password-field">
                <input
                  name="password"
                  type={visible ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={6}
                  required
                  placeholder="Щонайменше 6 символів"
                />
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setVisible(!visible)}
                  aria-label={visible ? "Приховати пароль" : "Показати пароль"}
                  aria-pressed={visible}
                >
                  {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </span>
            </label>
            {error && <ErrorMessage>{error}</ErrorMessage>}
            <button className="button primary" disabled={busy} type="submit">
              {busy ? "Зачекайте…" : register ? "Створити акаунт" : "Увійти"}
            </button>
          </form>
          <p className="form-hint">
            Ваші контакти доступні лише у вашому акаунті.
          </p>
        </div>
        <span className="auth-copyright">
          Коло · простір для важливих зв’язків
        </span>
      </section>
    </div>
  );
}
