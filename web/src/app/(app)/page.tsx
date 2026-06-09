import { DashboardClient } from "./dashboard-client";
import { serverFetch } from "@/lib/server-api";

type Stats = { schedules: number; groups: number; excluded: number; keywords: number };

// Server component: pre-fetch stats so the first paint already shows numbers.
// The client component then takes over for real-time updates over Socket.IO
// and 30-second SWR revalidation.
export default async function Page() {
  const initialStats = await serverFetch<Stats>("/api/stats");
  return <DashboardClient initialStats={initialStats} />;
}
