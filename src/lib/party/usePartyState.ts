"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Member, Party, QueueRow } from "./types";

let client: ReturnType<typeof createClient> | null = null;
/** Um cliente só por aba (sessão e conexão em tempo real compartilhadas). */
export function supabaseBrowser() {
  client ??= createClient();
  return client;
}

/**
 * Estado da festa sempre atualizado: busca no banco e escuta mudanças em tempo real.
 * Por segurança também confere a cada 10 segundos e quando a tela volta a aparecer
 * (celulares desligam a conexão quando a tela apaga).
 */
export function usePartyState(partyId: string) {
  const supabase = supabaseBrowser();
  const [party, setParty] = useState<Party | null>(null);
  const [items, setItems] = useState<QueueRow[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    const [p, q, m] = await Promise.all([
      supabase.from("parties").select("*").eq("id", partyId).maybeSingle(),
      supabase
        .from("queue_items")
        .select("*")
        .eq("party_id", partyId)
        .neq("status", "removed")
        .order("sort_key", { ascending: true }),
      supabase.from("party_members").select("user_id, display_name").eq("party_id", partyId),
    ]);
    if (p.error || q.error) {
      setOffline(true);
      return;
    }
    setOffline(false);
    setParty(p.data as Party | null);
    setItems((q.data ?? []) as QueueRow[]);
    setMembers((m.data ?? []) as Member[]);
    setLoaded(true);
  }, [supabase, partyId]);

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(refresh, 120);
  }, [refresh]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    const channel = supabase
      .channel(`festa-${partyId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "queue_items", filter: `party_id=eq.${partyId}` }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "parties", filter: `id=eq.${partyId}` }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "party_members", filter: `party_id=eq.${partyId}` }, schedule)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") schedule();
      });

    const poll = setInterval(refresh, 10_000);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);

    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [supabase, partyId, refresh, schedule]);

  const current = useMemo(() => items.find((i) => i.status === "playing") ?? null, [items]);
  const waiting = useMemo(() => items.filter((i) => i.status === "waiting"), [items]);

  /** Músicas que o YouTube não deixou tocar. */
  const failed = useMemo(() => items.filter((i) => i.status === "error"), [items]);

  return { party, items, current, waiting, failed, members, loaded, offline, refresh };
}
