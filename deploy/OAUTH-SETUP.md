# Optional OAuth login

For local testing, start with the email option in [the web environment template](../web/.env.example). Google and Microsoft sign-in are disabled by default in [the local Supabase configuration](../supabase/config.toml).

To use an identity provider, register your own OAuth application. Use the callback URL shown by your Supabase project and allow the web app’s `/auth/callback` return path in Supabase. Keep provider secrets on the auth server. Enable only configured providers in `NEXT_PUBLIC_AUTH_PROVIDERS` using the names `google`, `azure` and `email`. Restart the web app after changing browser settings.
