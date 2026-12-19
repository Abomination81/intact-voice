import type { Metadata } from "next";
import { CallbackScreen } from "@/components/auth/CallbackScreen";

export const metadata: Metadata = { title: "Signing in", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** The one place every sign-in returns to (Google, Microsoft, email links). See CallbackScreen. */
export default function AuthCallbackPage() {
  return <CallbackScreen />;
}
