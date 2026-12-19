"use client";
import { useEffect, useState } from "react";

const BANNER = 'section[aria-label="Cookie choices"]';

/**
 * Keeps the sign-in form's buttons and legal links clear of the fixed cookie banner on phones and tablets.
 * Watches the document for the banner (rendered by ConsentProvider in the root layout) and adds matching
 * space below the form column while it is on screen. Renders nothing once a cookie choice has been made.
 */
export function ConsentSpacer() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => setOpen(document.querySelector(BANNER) !== null);
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  if (!open) return null;
  return <div aria-hidden className="h-[140px] shrink-0 sm:h-[120px] lg:hidden" />;
}
