"use client";

import { useState } from "react";
import { MessageCircle, Send } from "lucide-react";
import { AppShell } from "@/components/app-shell";

export default function ChatPage() {
  const [text, setText] = useState("");

  // TODO: підключення Socket.IO

  function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!text.trim()) return;

    // TODO: надсилання повідомлення через Socket.IO

    setText("");
  }

  return (
    <AppShell>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ПРОСТІР ДЛЯ РОЗМОВ</span>
          <h1>
            Спільний чат<span>.</span>
          </h1>
          <p>Діліться думками та залишайтеся на зв’язку.</p>
        </div>
      </div>
      <section className="chat-panel" aria-label="Чат">
        <div className="chat-main">
          <header className="chat-header">
            <span className="chat-header-icon">
              <MessageCircle size={23} />
            </span>
            <div>
              <h2>Спільний простір</h2>
              <p>Ваше коло на зв’язку</p>
            </div>
          </header>
          <div className="chat-scroll" role="log" aria-label="Повідомлення">
            {/* TODO: список повідомлень */}
          </div>
          <form className="chat-composer" onSubmit={sendMessage}>
            <label className="sr-only" htmlFor="message">
              Повідомлення
            </label>
            <input
              id="message"
              placeholder="Напишіть повідомлення…"
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={1000}
              autoComplete="off"
              required
            />
            <button
              className="button primary"
              type="submit"
              disabled={!text.trim()}
              aria-label="Надіслати повідомлення"
            >
              <Send size={19} />
              <span>Надіслати</span>
            </button>
          </form>
          <footer className="chat-footer">
            Простір для спілкування з вашим колом.
          </footer>
        </div>
      </section>
    </AppShell>
  );
}
