"use client";

import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";

let singleton: Socket | null = null;

export function getSocket(): Socket {
  if (!singleton) {
    singleton = io({
      path: "/socket.io",
      withCredentials: true,
      autoConnect: true,
      transports: ["websocket", "polling"],
    });
  }
  return singleton;
}

export type BotStatusEvent = {
  botId: string;
  status: string;
  qr?: string | null;
};

export type LogEvent = {
  time: string;
  type: string;
  message: string;
};

export function useBotChannel(botId: string | undefined) {
  const [status, setStatus] = useState<BotStatusEvent | null>(null);
  const [logs, setLogs] = useState<LogEvent[]>([]);
  const joinedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!botId) return;
    const socket = getSocket();
    const onStatus = (event: BotStatusEvent) => {
      if (event.botId === botId) setStatus(event);
    };
    const onLog = (event: LogEvent) => {
      // Only keep logs for the active bot or system messages
      if (event.message.includes(`[`)) {
        setLogs((prev) => [event, ...prev].slice(0, 200));
      }
    };
    const onInit = (payload: { logs: LogEvent[] }) => {
      if (Array.isArray(payload?.logs)) setLogs(payload.logs.slice().reverse().slice(0, 200));
    };

    socket.on("status", onStatus);
    socket.on("log", onLog);
    socket.on("init", onInit);

    const join = () => {
      if (joinedRef.current === botId) return;
      socket.emit("join-bot", botId);
      joinedRef.current = botId;
    };
    if (socket.connected) join();
    else socket.once("connect", join);

    return () => {
      socket.off("status", onStatus);
      socket.off("log", onLog);
      socket.off("init", onInit);
      joinedRef.current = null;
    };
  }, [botId]);

  return { status, logs };
}
