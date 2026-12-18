"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { qk } from "@/lib/queries";
import type { CardDetailDTO } from "@/lib/types";
import { getClientId } from "@/lib/rpc-client";

type Status = "connecting" | "live" | "offline";

interface RealtimeContextValue {
  status: Status;
  setProjectId: (id: string | null) => void;
}

const RealtimeContext = createContext<RealtimeContextValue>({ status: "connecting", setProjectId: () => {} });

export function useRealtimeStatus() {
  return useContext(RealtimeContext).status;
}

/** Board pages call this to join their project's event stream. */
export function useRealtimeProject(projectId: string | null) {
  const { setProjectId } = useContext(RealtimeContext);
  useEffect(() => {
    setProjectId(projectId);
    return () => setProjectId(null);
  }, [projectId, setProjectId]);
}

interface ProjectEvent {
  type: "project";
  projectId: string;
  cardIds: string[];
  board: boolean;
  itemIds?: string[];
  forums?: boolean;
  tierLists?: boolean;
  clientId?: string | null;
}

/**
 * One Server-Sent Events connection per tab. Events are small "something changed"
 * signals; affected queries are invalidated (debounced) so every client converges
 * on the authoritative server state.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("connecting");
  const pending = useRef<{ boards: Set<string>; cards: Set<string>; forums: Set<string>; items: Set<string>; tierLists: Set<string>; notifications: boolean; timer: ReturnType<typeof setTimeout> | null }>({
    boards: new Set(),
    cards: new Set(),
    forums: new Set(),
    items: new Set(),
    tierLists: new Set(),
    notifications: false,
    timer: null,
  });

  useEffect(() => {
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    let disposed = false;
    let hadConnection = false;

    /** Cards that show a changed card live (they link to it, or it links to them) refresh with it. */
    const refreshLinked = (changed: ReadonlySet<string>) => {
      if (!changed.size) return;
      for (const [key, data] of queryClient.getQueriesData<CardDetailDTO>({ queryKey: ["card"] })) {
        if (!data || typeof data !== "object" || !("canvasLinks" in data) || changed.has(data.id)) continue;
        const shown = [...data.canvasLinks.map((l) => l.card.id), ...data.linkedFrom.map((b) => b.card.id)];
        if (shown.some((id) => changed.has(id))) void queryClient.invalidateQueries({ queryKey: key });
      }
    };

    const flush = () => {
      const p = pending.current;
      p.timer = null;
      for (const id of p.boards) void queryClient.invalidateQueries({ queryKey: qk.board(id) });
      // The sidebar lists each project's boards and review counts.
      if (p.boards.size) void queryClient.invalidateQueries({ queryKey: ["projects"] });
      for (const id of p.cards) {
        void queryClient.invalidateQueries({ queryKey: qk.card(id) });
        void queryClient.invalidateQueries({ queryKey: qk.cardActivity(id) });
      }
      refreshLinked(p.cards);
      for (const id of p.forums) void queryClient.invalidateQueries({ queryKey: qk.forums(id) });
      for (const id of p.tierLists) void queryClient.invalidateQueries({ queryKey: qk.tierLists(id) });
      for (const id of p.items) {
        void queryClient.invalidateQueries({ queryKey: qk.item(id) });
        void queryClient.invalidateQueries({ queryKey: qk.itemActivity(id) });
      }
      if (p.notifications) void queryClient.invalidateQueries({ queryKey: qk.notifications() });
      p.boards.clear();
      p.cards.clear();
      p.forums.clear();
      p.items.clear();
      p.tierLists.clear();
      p.notifications = false;
    };
    const schedule = () => {
      if (!pending.current.timer) pending.current.timer = setTimeout(flush, 200);
    };

    const connect = () => {
      if (disposed) return;
      setStatus("connecting");
      source = new EventSource(`/api/realtime${projectId ? `?projectId=${projectId}` : ""}`);
      source.addEventListener("ready", () => {
        attempts = 0;
        setStatus("live");
        // Catch up on changes made before the stream was open: between the server rendering the
        // page and this connection (first load), or while disconnected (reconnects).
        if (projectId) {
          void queryClient.invalidateQueries({ queryKey: qk.board(projectId) });
          void queryClient.invalidateQueries({ queryKey: qk.forums(projectId) });
          void queryClient.invalidateQueries({ queryKey: qk.tierLists(projectId) });
        }
        void queryClient.invalidateQueries({ queryKey: ["projects"] });
        if (hadConnection) {
          void queryClient.invalidateQueries({ queryKey: ["card"] });
          void queryClient.invalidateQueries({ queryKey: qk.notifications() });
        }
        hadConnection = true;
      });
      source.addEventListener("project", (e) => {
        const event = JSON.parse((e as MessageEvent<string>).data) as ProjectEvent;
        const own = event.clientId === getClientId();
        if (event.board && !own) pending.current.boards.add(event.projectId);
        for (const id of event.cardIds) if (!own) pending.current.cards.add(id);
        if (event.forums && !own) pending.current.forums.add(event.projectId);
        if (event.tierLists && !own) pending.current.tierLists.add(event.projectId);
        for (const id of event.itemIds ?? []) if (!own) pending.current.items.add(id);
        // Our own writes still change other people's views of shared data (e.g. activity); refresh lightly.
        if (own) {
          for (const id of event.cardIds) void queryClient.invalidateQueries({ queryKey: qk.cardActivity(id) });
          for (const id of event.itemIds ?? []) void queryClient.invalidateQueries({ queryKey: qk.itemActivity(id) });
          // Our change to one card is news to the cards that show it.
          refreshLinked(new Set(event.cardIds));
        }
        schedule();
      });
      source.addEventListener("notification", () => {
        pending.current.notifications = true;
        schedule();
      });
      source.addEventListener("revoked", () => {
        source?.close();
        window.location.reload();
      });
      source.onerror = () => {
        if (source?.readyState === EventSource.CLOSED) {
          setStatus("offline");
          source.close();
          attempts += 1;
          retryTimer = setTimeout(connect, Math.min(30_000, 2000 * attempts));
        } else {
          setStatus("connecting");
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      source?.close();
    };
  }, [projectId, queryClient]);

  return <RealtimeContext.Provider value={{ status, setProjectId }}>{children}</RealtimeContext.Provider>;
}
