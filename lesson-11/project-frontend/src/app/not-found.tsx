import Link from "next/link";
export default function NotFound() {
  return (
    <div className="full-state">
      <h1>Сторінку не знайдено</h1>
      <p>Можливо, посилання змінилося.</p>
      <Link className="button primary" href="/contacts">
        До контактів
      </Link>
    </div>
  );
}
