"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  Mail,
  Pencil,
  Phone,
  Trash2,
} from "lucide-react";
import { api, messageOf } from "@/lib/api";
import type { Contact } from "@/lib/types";
import { useAuth } from "./auth-provider";
import { Avatar, ErrorMessage, formatDate, Spinner } from "./ui";
import { ContactForm } from "./contact-form";
import { DeleteContact } from "./delete-contact";

export function ContactDetails({ id }: { id: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const [contact, setContact] = useState<Contact | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [revision, setRevision] = useState(0);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setCategoryError(null);
    if (
      !/^\d+$/.test(id) ||
      !Number.isSafeInteger(Number(id)) ||
      Number(id) <= 0
    ) {
      setError("Контакт не знайдено.");
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const record = await api.contact(Number(id), controller.signal);
        if (!record || record.user_id !== user?.id) {
          setContact(null);
          setError("Контакт не знайдено.");
          return;
        }
        setContact(record);
        // Детальний endpoint не включає category, тому назву отримуємо окремо.
        try {
          const categories = await api.categories(controller.signal);
          if (!controller.signal.aborted)
            setContact({
              ...record,
              category: categories.find(
                (category) => category.id === record.category_id,
              ),
            });
        } catch (failure) {
          if (!controller.signal.aborted) setCategoryError(messageOf(failure));
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError(messageOf(failure));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [id, user?.id, revision]);

  return (
    <>
      <Link className="back-link" href="/contacts">
        <ChevronLeft size={18} />
        Усі контакти
      </Link>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ЛЮДИНА У ВАШОМУ КОЛІ</span>
          <h1>Картка контакту</h1>
        </div>
      </div>
      {loading ? (
        <Spinner />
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
      ) : (
        contact && (
          <article className="detail-card">
            <div className="detail-cover" aria-hidden="true">
              <span />
              <span />
            </div>
            <div className="detail-body">
              <div className="detail-identity">
                <Avatar name={contact.name} photo={contact.photo} large />
                <div>
                  <h2>{contact.name}</h2>
                  <span className="category-tag">
                    {contact.category?.name ||
                      `Категорія №${contact.category_id}`}
                  </span>
                </div>
              </div>
              {categoryError && <ErrorMessage>{categoryError}</ErrorMessage>}
              <dl className="detail-channels">
                <div>
                  <dt>
                    <Mail size={20} />
                    Електронна пошта
                  </dt>
                  <dd>
                    <a href={`mailto:${contact.email}`}>{contact.email}</a>
                  </dd>
                </div>
                <div>
                  <dt>
                    <Phone size={20} />
                    Телефон
                  </dt>
                  <dd>
                    <a href={`tel:${contact.phone.replace(/[^+\d]/g, "")}`}>
                      {contact.phone}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt>
                    <CalendarDays size={20} />
                    Додано до кола
                  </dt>
                  <dd>{formatDate(contact.createdAt)}</dd>
                </div>
              </dl>
              <div className="detail-actions">
                <button
                  className="button primary"
                  onClick={() => setEditing(true)}
                >
                  <Pencil size={18} />
                  Редагувати контакт
                </button>
                <button
                  className="button secondary danger-text"
                  onClick={() => setDeleting(true)}
                >
                  <Trash2 size={18} />
                  Видалити
                </button>
              </div>
            </div>
          </article>
        )
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {contact && editing && (
        <ContactForm
          contact={contact}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setNotice("Контакт оновлено.");
            setRevision((value) => value + 1);
          }}
        />
      )}
      {contact && deleting && (
        <DeleteContact
          contact={contact}
          onClose={() => setDeleting(false)}
          onDeleted={() => router.replace("/contacts")}
        />
      )}
    </>
  );
}
