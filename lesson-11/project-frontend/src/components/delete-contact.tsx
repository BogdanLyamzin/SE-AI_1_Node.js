"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { api, messageOf } from "@/lib/api";
import type { Contact } from "@/lib/types";
import { ErrorMessage, Modal } from "./ui";

export function DeleteContact({
  contact,
  onClose,
  onDeleted,
}: {
  contact: Contact;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title="Видалити контакт?" onClose={onClose} busy={busy}>
      <div className="delete-symbol">
        <Trash2 size={26} />
      </div>
      <p>
        Контакт <strong>{contact.name}</strong> буде видалено з вашого кола. Цю
        дію неможливо скасувати.
      </p>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      <div className="modal-actions">
        <button className="button secondary" disabled={busy} onClick={onClose}>
          Скасувати
        </button>
        <button
          className="button danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await api.deleteContact(contact.id);
              onDeleted();
            } catch (failure) {
              setError(messageOf(failure));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Видаляємо…" : "Видалити"}
        </button>
      </div>
    </Modal>
  );
}
