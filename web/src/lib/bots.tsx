"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { api, fetcher } from "./api";

export type Bot = {
  id: string;
  name: string;
  status: string;
  platform: string;
  qr?: string | null;
};

type BotsCtx = {
  bots: Bot[];
  activeBotId: string | null;
  activeBot: Bot | null;
  setActiveBot: (id: string) => Promise<void>;
  refresh: () => Promise<unknown>;
  loading: boolean;
};

const Ctx = createContext<BotsCtx | null>(null);

function readBotIdCookie(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|; )bot_id=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export function BotsProvider({ children }: { children: React.ReactNode }) {
  const { data, mutate, isLoading } = useSWR<Bot[]>("/api/bots", fetcher, { refreshInterval: 15000 });
  const [activeBotId, setActiveBotId] = useState<string | null>(null);

  useEffect(() => {
    const fromCookie = readBotIdCookie();
    if (fromCookie) setActiveBotId(fromCookie);
    else if (data && data[0]) setActiveBotId(data[0].id);
  }, [data]);

  const setActiveBot = useCallback(async (id: string) => {
    await api.post(`/api/bots/${encodeURIComponent(id)}/switch`);
    setActiveBotId(id);
    await mutate();
  }, [mutate]);

  const value = useMemo<BotsCtx>(() => ({
    bots: data || [],
    activeBotId,
    activeBot: (data || []).find((b) => b.id === activeBotId) || null,
    setActiveBot,
    refresh: () => mutate(),
    loading: isLoading,
  }), [data, activeBotId, isLoading, mutate, setActiveBot]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBots() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useBots must be used within BotsProvider");
  return ctx;
}
