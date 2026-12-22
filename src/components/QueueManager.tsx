"use client";

import { useState } from "react";
import { partyErrorMessage } from "@/lib/party/errors";
import { songLabel, type QueueRow } from "@/lib/party/types";
import { supabaseBrowser } from "@/lib/party/usePartyState";

/** Lista da fila com os botões do anfitrião: Subir, Descer e Tirar da fila. */
export function QueueManager({
  items,
  onMessage,
  onChanged,
}: {
  items: QueueRow[];
  onMessage: (m: { kind: "ok" | "error"; text: string }) => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);

  async function run(id: string, fn: "move_up" | "move_down" | "remove", label: string) {
    setBusy(id);
    const supabase = supabaseBrowser();
    const { error } =
      fn === "remove"
        ? await supabase.rpc("remove_from_queue", { p_item: id })
        : await supabase.rpc("move_in_queue", { p_item: id, p_dir: fn === "move_up" ? -1 : 1 });
    setBusy(null);
    onMessage(error ? { kind: "error", text: partyErrorMessage(error) } : { kind: "ok", text: label });
    onChanged();
  }

  if (items.length === 0) return <p className="hint">Ninguém na fila agora.</p>;

  return (
    <ol className="manage-list">
      {items.map((it, idx) => (
        <li key={it.id}>
          <p className="manage-text">
            <strong>
              {idx + 1}. {it.singer_name}
            </strong>{" "}
            – {songLabel(it)}
          </p>
          <div className="manage-buttons">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy === it.id || idx === 0}
              onClick={() => run(it.id, "move_up", `${it.singer_name} subiu na fila.`)}
            >
              Subir
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy === it.id || idx === items.length - 1}
              onClick={() => run(it.id, "move_down", `${it.singer_name} desceu na fila.`)}
            >
              Descer
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy === it.id}
              onClick={() => run(it.id, "remove", `Música de ${it.singer_name} tirada da fila.`)}
            >
              Tirar da fila
            </button>
          </div>
        </li>
      ))}
    </ol>
  );
}
