import { invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function App() {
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
    <main>
      <h1>Привет, Kerno!</h1>
      <button type="button" disabled={checking} onClick={checkDesktop}>
        {checking ? "Проверяем…" : "Проверить Rust и SQLite"}
      </button>
      <p role="status">{status}</p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
