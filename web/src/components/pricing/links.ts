import { checkoutId, type Billing, type Plan } from "@/lib/plans";

/** Signup link for a plan (API ids as they are, web app ids as "app-pro"). The auth flow carries `plan` and `billing` through to Stripe checkout. */
export const signupHref = (plan: Plan, billing: Billing) => `/signup?plan=${checkoutId(plan)}&billing=${billing}`;
