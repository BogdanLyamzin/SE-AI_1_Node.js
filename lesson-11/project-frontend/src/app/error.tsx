"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="full-state">
      <h1>Не вдалося відкрити сторінку</h1>
      <p>Повторіть спробу.</p>
      <button className="button primary" onClick={reset}>
        Спробувати ще раз
      </button>
    </div>
  );
}
