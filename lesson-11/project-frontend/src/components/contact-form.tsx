"use client";

import { useEffect, useState } from "react";
import { ImagePlus, Plus } from "lucide-react";
import { api, messageOf } from "@/lib/api";
import type { Category, Contact, ContactFields } from "@/lib/types";
import { Avatar, ErrorMessage, Modal, Spinner } from "./ui";

export function ContactForm({
  contact,
  onClose,
  onSaved,
}: {
  contact?: Contact;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState(
    String(contact?.category_id ?? ""),
  );
  const [categoryName, setCategoryName] = useState("");
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [categoryLoading, setCategoryLoading] = useState(true);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setCategoryLoading(true);
    setCategoryError(null);
    api
      .categories(controller.signal)
      .then(setCategories)
      .catch((failure) => {
        if (!controller.signal.aborted) setCategoryError(messageOf(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setCategoryLoading(false);
      });
    return () => controller.abort();
  }, [revision]);
  useEffect(() => {
    if (!photo) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function addCategory() {
    const name = categoryName.trim();
    if (!name) return;
    setCategoryBusy(true);
    setCategoryError(null);
    try {
      const created = await api.createCategory(name);
      setCategories((current) => [...current, created]);
      setCategoryId(String(created.id));
      setCategoryName("");
    } catch (failure) {
      setCategoryError(messageOf(failure));
    } finally {
      setCategoryBusy(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (photoError) return;
    const form = new FormData(event.currentTarget);
    const fields: ContactFields = {
      name: String(form.get("name")).trim(),
      email: String(form.get("email")).trim(),
      phone: String(form.get("phone")).trim(),
      category_id: Number(categoryId),
    };
    if (
      fields.name.length < 2 ||
      fields.phone.length < 7 ||
      !fields.category_id
    ) {
      setError("Перевірте ім’я, телефон та категорію.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (contact) {
        const changes: Partial<ContactFields> = {};
        if (fields.name !== contact.name) changes.name = fields.name;
        if (fields.email !== contact.email) changes.email = fields.email;
        if (fields.phone !== contact.phone) changes.phone = fields.phone;
        if (fields.category_id !== contact.category_id)
          changes.category_id = fields.category_id;
        if (Object.keys(changes).length)
          await api.updateContact(contact.id, changes);
      } else {
        const body = new FormData();
        Object.entries(fields).forEach(([key, value]) =>
          body.append(key, String(value)),
        );
        if (photo) body.append("photo", photo);
        await api.createContact(body);
      }
      onSaved();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={contact ? "Редагувати контакт" : "Новий контакт"}
      onClose={onClose}
      busy={busy || categoryBusy}
    >
      <p className="modal-description">
        {contact
          ? "Оновіть дані, щоб залишатися на зв’язку."
          : "Додайте людину до свого кола."}
      </p>
      <form className="form-fields" onSubmit={submit}>
        {!contact && (
          <div className="photo-upload">
            <Avatar name="К" photo={preview} large />
            <label className="photo-input">
              <ImagePlus size={19} />
              <span>Додати фото</span>
              <input
                className="sr-only"
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                aria-label="Фото контакту"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setPhotoError(null);
                  setPhoto(null);
                  if (!file) return;
                  if (
                    ![
                      "image/jpeg",
                      "image/jpg",
                      "image/png",
                      "image/webp",
                    ].includes(file.type)
                  ) {
                    setPhotoError("Оберіть фото JPG, PNG або WebP.");
                    event.target.value = "";
                    return;
                  }
                  if (file.size > 5 * 1024 * 1024) {
                    setPhotoError("Розмір фото має бути не більше 5 МБ.");
                    event.target.value = "";
                    return;
                  }
                  setPhoto(file);
                }}
              />
              <span className="photo-file-name">
                {photo?.name || "Файл не вибрано"}
              </span>
              <small>JPG, PNG, WebP · до 5 МБ</small>
            </label>
          </div>
        )}
        {photoError && <ErrorMessage>{photoError}</ErrorMessage>}
        <label className="field">
          <span>Ім’я</span>
          <input
            name="name"
            defaultValue={contact?.name}
            minLength={2}
            required
            placeholder="Ім’я та прізвище"
            autoComplete="name"
          />
        </label>
        <label className="field">
          <span>Електронна пошта</span>
          <input
            name="email"
            defaultValue={contact?.email}
            type="email"
            required
            placeholder="name@example.com"
            autoComplete="email"
          />
        </label>
        <label className="field">
          <span>Телефон</span>
          <input
            name="phone"
            defaultValue={contact?.phone}
            type="tel"
            minLength={7}
            maxLength={20}
            required
            placeholder="+380 00 000 00 00"
            autoComplete="tel"
          />
        </label>
        <label className="field">
          <span>Категорія</span>
          <select
            name="category_id"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            required
            disabled={categoryLoading || categoryBusy}
          >
            <option value="">Оберіть категорію</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        {categoryLoading && <Spinner label="Завантажуємо категорії…" />}
        {!categoryLoading && !categories.length && !categoryError && (
          <p className="form-hint">
            Поки немає категорій. Створіть першу нижче.
          </p>
        )}
        <div className="category-create">
          <label className="field">
            <span>Нова категорія</span>
            <input
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              placeholder="Назва категорії"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void addCategory();
                }
              }}
            />
          </label>
          <button
            type="button"
            className="button secondary"
            onClick={() => void addCategory()}
            disabled={categoryBusy || categoryLoading || !categoryName.trim()}
          >
            <Plus size={18} />
            {categoryBusy ? "Додаємо…" : "Додати"}
          </button>
        </div>
        {categoryError && (
          <>
            <ErrorMessage>{categoryError}</ErrorMessage>
            <button
              type="button"
              className="text-link"
              onClick={() => setRevision((value) => value + 1)}
            >
              Оновити категорії
            </button>
          </>
        )}
        {contact && (
          <p className="form-hint">
            Фото можна додати лише під час створення контакту.
          </p>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <div className="modal-actions">
          <button
            className="button secondary"
            type="button"
            disabled={busy || categoryBusy}
            onClick={onClose}
          >
            Скасувати
          </button>
          <button
            className="button primary"
            type="submit"
            disabled={
              busy ||
              categoryBusy ||
              categoryLoading ||
              !categoryId ||
              !!photoError
            }
          >
            {busy ? "Зберігаємо…" : "Зберегти контакт"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
