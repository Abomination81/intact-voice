import type { Metadata } from "next";
import { VoicesView } from "@/components/dashboard/VoicesView";

export const metadata: Metadata = { title: "Voices" };

export default async function VoicesPage({ searchParams }: PageProps<"/dashboard/voices">) {
  const { new: openNew } = await searchParams;
  return <VoicesView openNew={openNew === "1"} />;
}
