import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata: Metadata = pageMeta({ title: "Create account", path: "/signup", description: `Create a ${brand.name} account with Google, Microsoft or a one-time email link, then choose a web app or API plan.` });

export default function SignupPage() {
  return <AuthShell><AuthForm mode="signup" /></AuthShell>;
}
