"use client";
import { openCookieSettings } from "@/lib/consent";

/** Re-opens the cookie preferences dialog from anywhere (footer, legal pages). */
export function CookieSettingsButton({ className, children = "Cookie settings" }: { className?: string; children?: React.ReactNode }) {
  return (
    <button type="button" onClick={openCookieSettings} className={className}>{children}</button>
  );
}
