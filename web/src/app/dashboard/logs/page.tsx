import type { Metadata } from "next";
import { LogsView } from "@/components/dashboard/LogsView";

export const metadata: Metadata = { title: "Logs" };

export default async function LogsPage({ searchParams }: PageProps<"/dashboard/logs">) {
  const { id } = await searchParams;
  return <LogsView initialId={typeof id === "string" ? id : undefined} />;
}
