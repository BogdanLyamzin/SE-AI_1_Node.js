"use client";

import { useState, useEffect, useRef } from "react";
import { MessageCircle, Send } from "lucide-react";
import { io, type Socket } from "socket.io-client";

import { AppShell } from "@/components/app-shell";

import { getTokens } from "@/lib/tokens";
import { useAuth } from "@/components/auth-provider";

type ChatMessage = {
  id: string;
  authorId: number;
  author: string;
  text: string;
  timestamp: number;
};

interface ClientToServerEvents {
  "chat:send": (data: { text: string }) => void;
}

interface ServerToClientEvents {
  "chat:message": (message: ChatMessage) => void;
}

function ChatConnection() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const socketRef = useRef<
    Socket<ServerToClientEvents, ClientToServerEvents> | null
  >(null);

  const { user } = useAuth();

  useEffect(() => {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
      "http://localhost:3000",
      {
        autoConnect: false,
        auth: {
          token: getTokens()?.accessToken,
        },
      },
    );

    socketRef.current = socket;

    socket.on("connect", () => {
      console.log("Connected:", socket.id);
    });

    socket.on("disconnect", () => {
      console.log("Disconnected");
    });

    socket.on("connect_error", (error) => {
      console.log("Connection error:", error.message);
    });

    socket.on("chat:message", (message) => {
      setMessages((prevMessages) => [...prevMessages, message]);
    });

    socket.connect();

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!text.trim()) return;

    socketRef.current?.emit("chat:send", {
      text,
    });

    setText("");
  }

  return (
    <>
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
            <ul className="chat-messages">
              {messages.map((message) => {
                const isOwn = message.authorId === user?.id;

                return (
                  <li
                    key={message.id}
                    className={`chat-message ${isOwn ? "chat-message-own" : ""}`}
                  >
                    <strong>{isOwn ? "Ви" : message.author}</strong>
                    <p>{message.text}</p>
                    <time>
                      {new Date(message.timestamp).toLocaleTimeString()}
                    </time>
                  </li>
                );
              })}
            </ul>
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
    </>
  );
}

export default function ChatPage() {
  return (
    <AppShell>
      <ChatConnection />
    </AppShell>
  );
}
