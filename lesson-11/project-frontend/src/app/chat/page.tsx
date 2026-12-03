"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { Hash, MessageCircle, Send, Wifi, WifiOff } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { ErrorMessage } from "@/components/ui";
import {
  BACKEND_URL,
  freshAccessToken,
  messageOf,
  refreshTokens,
} from "@/lib/api";
import { getTokens, subscribeTokens } from "@/lib/tokens";
import type {
  ChatMessage,
  ClientToServerEvents,
  RoomId,
  ServerToClientEvents,
} from "@/lib/types";

// Тема 8: після зняття обгортки ChatSocket стає типізованим.
// Другий alias залишає початковий Socket валідним без видалення рядків.
type ChatSocket =
  /* LESSON_8_TYPES_BEGIN
  Socket<ServerToClientEvents, ClientToServerEvents>;
type UntypedSocketBeforeLesson8 =
LESSON_8_TYPES_END */
  Socket;

const rooms: { id: RoomId; label: string; description: string }[] = [
  { id: "general", label: "Загальний", description: "Місце для всіх розмов" },
  {
    id: "frontend",
    label: "Frontend",
    description: "Інтерфейси та користувацький досвід",
  },
  { id: "backend", label: "Backend", description: "Сервери, дані та API" },
];

function ChatConnection() {
  const { user } = useAuth();
  const socketRef = useRef<ChatSocket | null>(null);
  const roomRef = useRef<RoomId>("general");
  const ownSocketIds = useRef(new Set<string>());
  const messagesEnd = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Очікуємо підключення");
  const [socketId, setSocketId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [room, setRoom] = useState<RoomId>("general");

  let messagingEnabled = false;
  // messagingEnabled = true; // LESSON_7_UI
  let roomsEnabled = false;
  // roomsEnabled = true; // LESSON_10_UI

  // У початковому стані цей блок не виконується: навіть io() не викликається.
  /* LESSON_6_CONNECTION_BEGIN
  useEffect(() => {
    if (!user) return;
    setStatus("Підключаємося…");
    const socket: ChatSocket = io(BACKEND_URL, {
      autoConnect: false,
      reconnection: true,
      // auth: callback => { void freshAccessToken().then(token => { if (active) callback({ token }); }).catch(failure => { if (active) { setError(messageOf(failure)); setStatus("Потрібно повторити вхід"); socket.disconnect(); } }); }, // LESSON_11_AUTH
    });
    socketRef.current = socket;
    let active = true;
    let refreshedAfterError = false;
    let lastAccessToken = getTokens()?.accessToken;
    let unsubscribeTokens = () => {};

    function onConnect() {
      setStatus("Підключено");
      setSocketId(socket.id ?? null);
      if (socket.id) ownSocketIds.current.add(socket.id);
      setError(null);
      refreshedAfterError = false;
      // socket.emit("chat:join", roomRef.current); // LESSON_10_EVENTS
    }
    function onDisconnect() {
      setStatus("З’єднання втрачено. Перепідключаємося…");
      setSocketId(null);
    }
    function onConnectError(failure: Error & { data?: { code?: string } }) {
      setStatus("Не вдалося підключитися");
      setSocketId(null);
      setError("Сервер чату недоступний або відхилив підключення.");
      // if (failure.data?.code === "TOKEN_EXPIRED" && !refreshedAfterError) { refreshedAfterError = true; void refreshTokens().then(() => { if (active) socket.connect(); }).catch(error => { if (active) setError(messageOf(error)); }); } // LESSON_11_RETRY
    }
    function onMessage(message: ChatMessage) {
      // if (message.roomId !== roomRef.current) return; // LESSON_10_FILTER
      setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
    }
    function onChatError(message: string) {
      // Не показуємо необроблені технічні помилки сервера користувачеві.
      setError("Повідомлення не надіслано. Перевірте текст і вибрану кімнату та спробуйте ще раз.");
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    // socket.on("chat:message", onMessage); // LESSON_7_EVENTS
    // socket.on("chat:error", onChatError); // LESSON_7_EVENTS

    // unsubscribeTokens = subscribeTokens(() => { const token = getTokens()?.accessToken; if (!token) { socket.disconnect(); setSocketId(null); setMessages([]); } else if (token !== lastAccessToken) { lastAccessToken = token; if (socket.connected) socket.disconnect().connect(); } }); // LESSON_11_TOKEN_CHANGES

    socket.connect();
    return () => {
      active = false;
      unsubscribeTokens();
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("chat:message", onMessage);
      socket.off("chat:error", onChatError);
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [user?.id]);
  LESSON_6_CONNECTION_END */

  /* LESSON_10_ROOMS_BEGIN
  useEffect(() => {
    const previous = roomRef.current;
    if (previous === room) return;
    roomRef.current = room;
    setMessages([]);
    setError(null);
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit("chat:leave", previous);
      socket.emit("chat:join", room);
    }
  }, [room]);
  LESSON_10_ROOMS_END */

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [messages]);

  function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    /* LESSON_7_SEND_BEGIN
    const socket = socketRef.current;
    const messageText = text.trim();
    if (!socket?.connected) { setError("Дочекайтеся з’єднання із сервером."); return; }
    if (!messageText || messageText.length > 1000) return;
    const payload: { text: string; roomId?: RoomId } = { text: messageText };
    // payload.roomId = roomRef.current; // LESSON_10_SEND
    socket.emit("chat:send", payload);
    setText("");
    setError(null);
    LESSON_7_SEND_END */
  }

  const selectedRoom = rooms.find((item) => item.id === room)!;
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
        <span
          className={`connection-badge ${socketId ? "connected" : ""}`}
          role="status"
        >
          {socketId ? <Wifi size={16} /> : <WifiOff size={16} />}
          {status}
        </span>
      </div>
      <section
        className={`chat-panel ${roomsEnabled ? "with-rooms" : ""}`}
        aria-label="Чат"
      >
        {roomsEnabled && (
          <aside className="chat-rooms" aria-label="Кімнати чату">
            <h2>Кімнати</h2>
            {rooms.map((item) => (
              <button
                key={item.id}
                className={room === item.id ? "active" : ""}
                onClick={() => setRoom(item.id)}
                aria-pressed={room === item.id}
              >
                <Hash size={18} />
                {item.label}
              </button>
            ))}
          </aside>
        )}
        <div className="chat-main">
          <header className="chat-header">
            <span className="chat-header-icon">
              <MessageCircle size={23} />
            </span>
            <div>
              <h2>{roomsEnabled ? selectedRoom.label : "Спільний простір"}</h2>
              <p>
                {roomsEnabled
                  ? selectedRoom.description
                  : "Ваше коло на зв’язку"}
              </p>
            </div>
          </header>
          {socketId && (
            <p className="socket-id">
              Ідентифікатор з’єднання: <code>{socketId}</code>
            </p>
          )}
          {error && <ErrorMessage>{error}</ErrorMessage>}
          <div className="chat-scroll">
            <div
              className="chat-history"
              role="log"
              aria-label="Повідомлення"
              aria-live="polite"
              aria-relevant="additions"
            >
              {!messages.length && (
                <div className="chat-empty">
                  <span className="empty-icon">
                    <MessageCircle size={38} strokeWidth={1.3} />
                  </span>
                  <h3>
                    {messagingEnabled
                      ? "Почніть розмову"
                      : "Тут починається спілкування"}
                  </h3>
                  <p>
                    {messagingEnabled
                      ? "Повідомлень поки немає. Напишіть першим."
                      : "Чат готовий до підключення. Незабаром тут з’являться ваші повідомлення."}
                  </p>
                </div>
              )}
              {messages.map((message) => {
                let own = ownSocketIds.current.has(message.author);
                // own = message.authorId === user?.id; // LESSON_11_OWN
                return (
                  <article
                    className={`chat-message ${own ? "chat-message-own" : ""}`}
                    key={message.id}
                  >
                    <strong>{own ? "Ви" : message.author}</strong>
                    <p>{message.text}</p>
                    <time dateTime={new Date(message.timestamp).toISOString()}>
                      {new Date(message.timestamp).toLocaleTimeString("uk-UA", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  </article>
                );
              })}
            </div>
            <div ref={messagesEnd} />
          </div>
          {messagingEnabled && (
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
                disabled={!socketId}
                autoComplete="off"
                required
              />
              <button
                className="button primary"
                type="submit"
                disabled={!socketId || !text.trim()}
                aria-label="Надіслати повідомлення"
              >
                <Send size={19} />
                <span>Надіслати</span>
              </button>
            </form>
          )}
          <footer className="chat-footer">
            Повідомлення зберігаються лише до перезавантаження сторінки.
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
