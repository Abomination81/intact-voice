import type { ReactElement } from "react";

export type EmailCategory = "Auth" | "Free try" | "Lifecycle" | "Usage and upgrades" | "API" | "Account";
export const CATEGORIES: EmailCategory[] = ["Auth", "Free try", "Lifecycle", "Usage and upgrades", "API", "Account"];

/** Every email gets the recipient; templates add their own fields. */
export type BaseProps = { email: string; firstName?: string };

export type EmailDemo<P> = { key?: string; label?: string; props: P };

export type EmailDefinition<P extends BaseProps = BaseProps> = {
  id: string;
  name: string;
  category: EmailCategory;
  /** What sends it: the event, webhook or job. Shown in the preview tool and EMAILS.md. */
  trigger: string;
  subject: (p: P) => string;
  preheader: (p: P) => string;
  Component: (p: P) => ReactElement;
  text: (p: P) => string;
  /** Realistic demo props for /dev/emails. Several when wording differs (web app vs API). */
  demos: EmailDemo<P>[];
};

export const defineEmail = <P extends BaseProps>(d: EmailDefinition<P>) => d;

export const hi = (p: BaseProps) => (p.firstName ? `Hi ${p.firstName},` : "Hi,");
