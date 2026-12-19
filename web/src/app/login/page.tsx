import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata: Metadata = pageMeta({ title: "Sign in", path: "/login", description: `Sign in to ${brand.name} with Google, Microsoft or a one-time email link. No password needed.` });

export default function LoginPage() {
  return <AuthShell><AuthForm mode="login" /></AuthShell>;
}
