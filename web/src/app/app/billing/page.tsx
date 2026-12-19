import type { Metadata } from "next";
import { AppBillingView } from "@/components/webapp/BillingView";

export const metadata: Metadata = { title: "Billing" };

export default function BillingPage() {
  return <AppBillingView />;
}
