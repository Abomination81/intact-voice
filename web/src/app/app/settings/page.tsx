import type { Metadata } from "next";
import { AppSettingsView } from "@/components/webapp/SettingsView";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return <AppSettingsView />;
}
