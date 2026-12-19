import type { Metadata } from "next";
import { KeysView } from "@/components/dashboard/KeysView";

export const metadata: Metadata = { title: "API keys" };

export default async function KeysPage({ searchParams }: PageProps<"/dashboard/keys">) {
  const { new: openNew } = await searchParams;
  return <KeysView openNew={openNew === "1"} />;
}
