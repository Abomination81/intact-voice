import type { Metadata } from "next";
import { AccountHome } from "@/components/account/AccountHome";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

/** Where sign-in lands without a plan: sends each person to the product they have, or lets them choose. */
export default function AccountPage() {
  return <AccountHome />;
}
