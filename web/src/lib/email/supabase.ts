/**
 * Auth emails sent by Supabase Auth (custom SMTP through Resend), not by sendEmail().
 * Each entry renders one of our templates with Supabase's template variables as the props, so the exported
 * HTML can be pasted into Supabase → Authentication → Emails (EMAILS.md §5). There are no passwords, so Supabase's
 * "Reset password" template is not used. Variable reference:
 * https://supabase.com/docs/guides/auth/auth-email-templates
 */
import type { TemplateId } from "./registry";

/** Supabase's email OTP / link lifetime (supabase/config.toml `otp_expiry = 3600`). Keep in step with the dashboard setting. */
export const SUPABASE_LINK_MINUTES = 60;

export const supabaseTemplates: { id: TemplateId; supabase: string; props: Record<string, unknown> }[] = [
  { id: "verify-email", supabase: "Confirm signup", props: { email: "{{ .Email }}", verifyUrl: "{{ .ConfirmationURL }}", expiresMinutes: SUPABASE_LINK_MINUTES } },
  { id: "magic-link", supabase: "Magic link", props: { email: "{{ .Email }}", signInUrl: "{{ .ConfirmationURL }}", expiresMinutes: SUPABASE_LINK_MINUTES } },
  { id: "email-changed", supabase: "Email address changed (security notification)", props: { email: "{{ .OldEmail }}", newEmail: "{{ .Email }}" } },
];
