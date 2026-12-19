import type { Metadata } from "next";
import { AppShell } from "@/components/webapp/Shell";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  title: { default: "Editor", template: `%s · ${brand.name}` },
  robots: { index: false },
};

export default function WebAppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
