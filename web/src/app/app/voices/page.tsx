import type { Metadata } from "next";
import { AppVoicesView } from "@/components/webapp/VoicesView";

export const metadata: Metadata = { title: "Voices" };

export default function VoicesPage() {
  return <AppVoicesView />;
}
