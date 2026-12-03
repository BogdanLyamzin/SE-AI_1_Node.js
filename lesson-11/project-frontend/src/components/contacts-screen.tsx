"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BookUser,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { api, messageOf } from "@/lib/api";
import type { Contact, ContactsResponse } from "@/lib/types";
import { Avatar, ErrorMessage, formatDate, Spinner } from "./ui";
import { ContactForm } from "./contact-form";
import { DeleteContact } from "./delete-contact";

export function ContactsScreen() {
  const [query, setQuery] = useState({
    page: 1,
    limit: 9,
    sort: "newest" as "newest" | "oldest",
    search: "",
  });
  const [search, setSearch] = useState("");
  const [data, setData] = useState<ContactsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(
      () =>
        setQuery((current) =>
          current.search === search.trim()
            ? current
            : { ...current, page: 1, search: search.trim() },
        ),
      350,
    );
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .contacts(query, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (
          result.pagination.totalPages > 0 &&
          query.page > result.pagination.totalPages
        ) {
          setQuery((current) => ({
            ...current,
            page: result.pagination.totalPages,
          }));
          return;
        }
        setData(result);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(messageOf(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [query, revision]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ВАША АДРЕСНА КНИГА</span>
          <h1>
            Мої контакти<span>.</span>
          </h1>
          <p>Усі важливі люди — в одному місці.</p>
        </div>
        <button className="button primary" onClick={() => setEditing("new")}>
          <Plus size={19} />
          Додати контакт
        </button>
      </div>
      <div className="overview">
        <div className="overview-stat">
          <span className="stat-icon">
            <Users size={26} />
          </span>
          <div>
            <span>Знайдено контактів</span>
            <strong>
              {loading || error ? "—" : (data?.pagination.totalItems ?? 0)}
            </strong>
          </div>
        </div>
        <div className="overview-tip">
          <BookUser size={30} strokeWidth={1.4} />
          <div>
            <strong>Важливі зв’язки починаються з малого</strong>
            <p>Збережіть контакт сьогодні, щоб легко знайти його завтра.</p>
          </div>
        </div>
      </div>
      <section aria-label="Список контактів">
        <div className="section-title">
          <h2>Ваше коло</h2>
          <span>Залишайтеся на зв’язку</span>
        </div>
        <div className="contacts-toolbar">
          <label className="search-field">
            <Search size={20} />
            <span className="sr-only">Пошук за ім’ям</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Знайти за ім’ям…"
              type="search"
            />
          </label>
          <div className="toolbar-actions">
            <label>
              <span className="sr-only">Сортування</span>
              <select
                value={query.sort}
                onChange={(event) =>
                  setQuery((current) => ({
                    ...current,
                    page: 1,
                    sort: event.target.value as "newest" | "oldest",
                  }))
                }
              >
                <option value="newest">Спочатку нові</option>
                <option value="oldest">Спочатку давні</option>
              </select>
            </label>
            <button
              className="icon-button"
              aria-label="Оновити контакти"
              disabled={loading}
              onClick={() => setRevision((value) => value + 1)}
            >
              <RefreshCw size={19} />
            </button>
            <div className="view-toggle" aria-label="Вигляд контактів">
              <button
                aria-label="Картки"
                aria-pressed={view === "grid"}
                onClick={() => setView("grid")}
              >
                <LayoutGrid size={18} />
              </button>
              <button
                aria-label="Список"
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
              >
                <List size={19} />
              </button>
            </div>
          </div>
        </div>
        {loading ? (
          <div className="contacts-loading">
            <Spinner label="Завантажуємо контакти…" />
            <div className="skeleton-grid" aria-hidden="true">
              {[1, 2, 3].map((id) => (
                <div className="skeleton" key={id} />
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="empty-state">
            <ErrorMessage>{error}</ErrorMessage>
            <button
              className="button secondary"
              onClick={() => setRevision((value) => value + 1)}
            >
              Спробувати ще раз
            </button>
          </div>
        ) : !data?.contacts.length ? (
          <div className="empty-state">
            <span className="empty-icon">
              <BookUser size={38} strokeWidth={1.3} />
            </span>
            <h3>
              {query.search ? "Нікого не знайшли" : "Ваше коло починається тут"}
            </h3>
            <p>
              {query.search
                ? "Спробуйте інше ім’я або очистьте пошук."
                : "Додайте перший контакт, щоб важливі люди завжди були поруч."}
            </p>
            <button
              className="button primary"
              onClick={() => (query.search ? setSearch("") : setEditing("new"))}
            >
              {query.search ? "Очистити пошук" : "Додати перший контакт"}
            </button>
          </div>
        ) : (
          <div
            className={`contacts-grid ${view === "list" ? "contacts-list" : ""}`}
          >
            {data.contacts.map((contact) => (
              <article className="contact-card" key={contact.id}>
                <div className="card-identity">
                  <Avatar name={contact.name} photo={contact.photo} />
                  <div>
                    <h3>
                      <Link href={`/contacts/${contact.id}`}>
                        {contact.name}
                      </Link>
                    </h3>
                    <span className="category-tag">
                      {contact.category?.name || "Без категорії"}
                    </span>
                  </div>
                </div>
                <div className="contact-channels">
                  <a href={`mailto:${contact.email}`}>
                    <Mail size={17} />
                    {contact.email}
                  </a>
                  <a href={`tel:${contact.phone.replace(/[^+\d]/g, "")}`}>
                    <Phone size={17} />
                    {contact.phone}
                  </a>
                </div>
                <div className="card-date">
                  <CalendarDays size={14} />
                  {formatDate(contact.createdAt)}
                </div>
                <footer className="card-footer">
                  <Link href={`/contacts/${contact.id}`}>Переглянути</Link>
                  <div>
                    <button
                      className="icon-button"
                      aria-label={`Редагувати ${contact.name}`}
                      onClick={() => setEditing(contact)}
                    >
                      <Pencil size={17} />
                    </button>
                    <button
                      className="icon-button delete-button"
                      aria-label={`Видалити ${contact.name}`}
                      onClick={() => setDeleting(contact)}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </footer>
              </article>
            ))}
          </div>
        )}
        <div className="pagination">
          <label>
            На сторінці{" "}
            <select
              value={query.limit}
              disabled={loading}
              onChange={(event) =>
                setQuery((current) => ({
                  ...current,
                  page: 1,
                  limit: Number(event.target.value),
                }))
              }
            >
              {[9, 18, 30].map((limit) => (
                <option key={limit} value={limit}>
                  {limit}
                </option>
              ))}
            </select>
          </label>
          <div className="pagination-controls">
            <button
              className="icon-button"
              disabled={loading || !!error || query.page <= 1}
              aria-label="Попередня сторінка"
              onClick={() =>
                setQuery((current) => ({ ...current, page: current.page - 1 }))
              }
            >
              <ChevronLeft size={20} />
            </button>
            <span>
              Сторінка {query.page} з{" "}
              {Math.max(data?.pagination.totalPages ?? 1, 1)}
            </span>
            <button
              className="icon-button"
              disabled={
                loading ||
                !!error ||
                query.page >= (data?.pagination.totalPages ?? 1)
              }
              aria-label="Наступна сторінка"
              onClick={() =>
                setQuery((current) => ({ ...current, page: current.page + 1 }))
              }
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      </section>
      {editing && (
        <ContactForm
          contact={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setNotice(
              editing === "new"
                ? "Контакт додано до вашого кола."
                : "Контакт оновлено.",
            );
            setEditing(null);
            setRevision((value) => value + 1);
          }}
        />
      )}
      {deleting && (
        <DeleteContact
          contact={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            setNotice("Контакт видалено.");
            setRevision((value) => value + 1);
          }}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </>
  );
}
