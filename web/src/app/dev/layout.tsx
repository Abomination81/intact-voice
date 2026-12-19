import type { Metadata } from "next";
import { notFound } from "next/navigation";

/** Everything under /dev is a development tool: never served in production, never indexed. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function DevLayout({ children }: LayoutProps<"/dev">) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
