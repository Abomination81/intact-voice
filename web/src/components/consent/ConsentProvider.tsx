"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  OPEN_SETTINGS_EVENT, flushPendingConversion, gpcEnabled, isPixelPath, readConsent, showsBanner, writeConsent,
  type Consent, type ConsentChoice,
} from "@/lib/consent";
import { grantAdvertising, loadGoogle, loadMeta, loadTikTok, onRoute, revokeAdvertising, updateGoogle } from "./pixels";
import { ConsentBanner } from "./ConsentBanner";
import { ConsentDialog } from "./ConsentDialog";

const noop = () => () => {};
/** True only after hydration, so the banner never renders on the server or flashes for people who already chose. */
const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

/**
 * Mounted once in the root layout. Shows the banner where tags could load, opens the preferences
 * dialog on the "iv:open-cookie-settings" window event, and loads pixels only after consent.
 */
export function ConsentProvider() {
  const pathname = usePathname() ?? "/";
  const hydrated = useHydrated();
  const [consent, setConsent] = useState<Consent | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [gpc, setGpc] = useState(false);

  // Read the stored choice once on the client.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cookie and navigator only exist after mount
    setConsent(readConsent());
    setGpc(gpcEnabled());
    setLoaded(true);
  }, []);

  useEffect(() => {
    const open = () => setDialog(true);
    window.addEventListener(OPEN_SETTINGS_EVENT, open);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, open);
  }, []);

  const allowed = isPixelPath(pathname);

  // Load tags after consent, on allowed paths only. Withdrawals are passed on to tags already loaded.
  useEffect(() => {
    if (!consent) return;
    if (allowed) {
      loadGoogle(consent);
      if (consent.advertising) { loadMeta(); loadTikTok(); grantAdvertising(); }
      // A purchase confirmed in /dashboard (where tags never run) is sent from here.
      flushPendingConversion();
    }
    updateGoogle(consent);
    if (!consent.advertising) revokeAdvertising();
  }, [consent, allowed]);

  // Page views on client-side navigation; tags are switched off when leaving the allowed paths.
  useEffect(() => {
    if (consent) onRoute(pathname, allowed, consent);
  }, [pathname, allowed, consent]);

  const save = useCallback((choice: ConsentChoice) => {
    setConsent(writeConsent(choice));
    setDialog(false);
  }, []);

  const defaults: ConsentChoice = consent ?? { analytics: false, advertising: false };
  const bannerVisible = hydrated && loaded && !consent && !dialog && showsBanner(pathname);

  return (
    <>
      <ConsentBanner open={bannerVisible} gpc={gpc}
        onAccept={() => save({ analytics: true, advertising: !gpc })}
        onReject={() => save({ analytics: false, advertising: false })}
        onCustomize={() => setDialog(true)} />
      {hydrated && (
        <ConsentDialog open={dialog} gpc={gpc} initial={defaults} hasChoice={!!consent}
          onClose={() => setDialog(false)} onSave={save} />
      )}
    </>
  );
}
