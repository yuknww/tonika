import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/AuthProvider";
import {
  queryKeysForRealtimeEvent,
  shouldShowRealtimeToast,
  toastMessageForEvent,
} from "@/features/realtime/invalidateOnEvent";
import type { RealtimeEvent } from "@/features/realtime/types";
import { useToastStack } from "@/components/ToastStackProvider";
import { refreshAccessToken } from "@/lib/api";
import { getAccessToken } from "@/lib/tokens";

const API_BASE = import.meta.env.VITE_API_BASE ?? "/api/v1";

const MIN_RECONNECT_MS = 1000;
const MAX_RECONNECT_MS = 30000;

function parseRealtimeEvent(raw: string): RealtimeEvent | null {
  try {
    return JSON.parse(raw) as RealtimeEvent;
  } catch {
    return null;
  }
}

async function resolveStreamToken(): Promise<string | null> {
  const token = getAccessToken();
  if (token) return token;
  const refreshed = await refreshAccessToken();
  if (!refreshed) return null;
  return getAccessToken();
}

/** Подключает SSE-поток real-time событий для авторизованного пользователя. */
export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const { pushToast } = useToastStack();
  const reconnectDelayRef = useRef(MIN_RECONNECT_MS);

  useEffect(() => {
    if (!isAuthenticated) return;

    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let cancelled = false;

    const handleEvent = (event: RealtimeEvent) => {
      for (const key of queryKeysForRealtimeEvent(event)) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
      if (shouldShowRealtimeToast(event, user?.id)) {
        pushToast(toastMessageForEvent(event), event.href ?? undefined);
      }
    };

    const connect = async () => {
      if (cancelled) return;

      const token = await resolveStreamToken();
      if (!token || cancelled) return;

      const url = `${API_BASE}/me/events/stream?token=${encodeURIComponent(token)}`;
      source = new EventSource(url);

      source.onmessage = (msg) => {
        reconnectDelayRef.current = MIN_RECONNECT_MS;
        const parsed = parseRealtimeEvent(msg.data);
        if (parsed) handleEvent(parsed);
      };

      source.onerror = async () => {
        source?.close();
        source = null;
        if (cancelled) return;

        await refreshAccessToken();
        const delay = reconnectDelayRef.current;
        reconnectDelayRef.current = Math.min(delay * 2, MAX_RECONNECT_MS);
        reconnectTimer = window.setTimeout(() => {
          void connect();
        }, delay);
      };
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible" && !source) {
        void connect();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    void connect();

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [isAuthenticated, user?.id, queryClient, pushToast]);

  return children;
}
