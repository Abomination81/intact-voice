import type { Metadata } from "next";
import { AppUsageView } from "@/components/webapp/UsageView";

export const metadata: Metadata = { title: "Usage" };

export default function UsagePage() {
  return <AppUsageView />;
}
