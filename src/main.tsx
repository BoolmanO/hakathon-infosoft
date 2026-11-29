import { invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import { useSyncExternalStore, useState } from "react";
import { createRoot } from "react-dom/client";
import { FlashcardReviewPage } from "./pages/FlashcardReview";
import "./styles.css";

function subscribeToLocation(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function getPage() {
  return window.location.hash === "#/review" ? "review" : "home";
}

function HomePage() {
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState("");

  async function checkDesktop() {
    setChecking(true);
    setStatus("");

    try {
      const response = await invoke<string>("greet");
      const database = Database.get("sqlite:kerno.db");
      await database.select(
        "SELECT rowid FROM chunks_fts WHERE chunks_fts MATCH $1 LIMIT 1",
        ["kerno"],
      );
      setStatus(`${response} Поиск SQLite FTS5 работает.`);
    } catch (error) {
      console.error("Desktop check failed", error);
      setStatus("Не удалось проверить Rust и SQLite.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <main className="page-container py-[clamp(2rem,12vh,6rem)]">
      <h1 className="mb-6 text-[clamp(2rem,8vw,4.5rem)] font-bold tracking-[-0.055em]">
        Привет, Kerno!
      </h1>
      <button type="button" disabled={checking} onClick={checkDesktop}>
        {checking ? "Проверяем…" : "Проверить Rust и SQLite"}
      </button>
      <p className="my-4 leading-normal" role="status">{status}</p>
    </main>
  );
}

function App() {
  const page = useSyncExternalStore(subscribeToLocation, getPage);
  const navLinkClassName =
    "rounded-md px-[clamp(0.25rem,2vw,0.75rem)] py-2 text-[0.875rem] font-semibold hover:bg-selected aria-[current=page]:bg-selected";

  return (
    <>
      <header className="border-b border-b-line bg-paper [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2">
        <div className="page-container flex items-center gap-[clamp(1rem,5vw,2.5rem)] py-3">
          <a className="text-[1.375rem] font-[750] tracking-[-0.06em]" href="#/">Kerno</a>
          <nav className="flex gap-1" aria-label="Основная навигация">
            <a className={navLinkClassName} href="#/" aria-current={page === "home" ? "page" : undefined}>
              Главная
            </a>
            <a className={navLinkClassName} href="#/review" aria-current={page === "review" ? "page" : undefined}>
              Повторение
            </a>
          </nav>
        </div>
      </header>
      {page === "review" ? <FlashcardReviewPage /> : <HomePage />}
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
