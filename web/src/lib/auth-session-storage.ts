/** IntactVoice needs a Supabase session, never a Google/Microsoft API credential. */
export function authSessionStorage(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">) {
  return {
    getItem: (key: string) => storage.getItem(key),
    removeItem: (key: string) => storage.removeItem(key),
    setItem: (key: string, value: string) => {
      let cleaned = value;
      try {
        const data = JSON.parse(value);
        if (data && typeof data === "object" && !Array.isArray(data) && typeof data.access_token === "string") {
          delete data.provider_token;
          delete data.provider_refresh_token;
          cleaned = JSON.stringify(data);
        }
      } catch { /* Preserve non-session SDK storage values, including PKCE verifiers. */ }
      storage.setItem(key, cleaned);
    },
  };
}
