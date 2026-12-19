/**
 * Data handling: single source of truth for legal pages, docs, dashboards, emails and marketing copy.
 * Company position (owner, Oct 2026): we don't keep customer text after the job is done and we never sell or share it.
 * These statements must match what the engine actually does (engine/src retention + cleanup). If you change the
 * engine's retention, change this file in the same commit. Never publish a claim the code doesn't enforce.
 */
export const dataPolicy = {
  storesContent: false,
  /** API: inputs are deleted when processing finishes; results wait for collection, then are deleted. */
  jobResultTtlMinutes: 60,
  api: "Your text is used to run the job and deleted when processing finishes. The result waits in our database, encrypted at rest by our database host, until your webhook receives it or you fetch it, then it's deleted. Anything not collected is deleted after 60 minutes.",
  logs: "Request logs keep metadata only: time, endpoint, status, word count and timing. Never the text.",
  idempotency: "Idempotency keys are remembered for 24 hours so retries aren't charged twice. Only the key, a hash of the request, the response status and the job ID are kept (plus a text-free reply for voice creation), never the text.",
  /** Voice profiles: samples are deleted after the profile is built. The profile itself is kept until you delete it. */
  voiceProfiles: "Writing samples are deleted once the profile is built. The profile is kept until you delete the voice. It holds style measurements and a few short example sentences from your samples, used to match your voice.",
  keeps: [
    "Account details: email, workspace name and sign-in records",
    "Billing records, held by our payment processor (we never see full card numbers)",
    "Usage records: time, endpoint, status, word counts and timing. Never the text",
    "API keys, stored hashed",
    "Voice profiles you create, until you delete them",
    "Email preferences (consent and unsubscribes) for the free-try emails, and a keyed hash of your email address so each address gets one free try",
  ],
  training: "We don't train models on your content.",
  selling: "We never sell or share your content with advertisers, data brokers or anyone else.",
  /**
   * The AI language-model provider (editing, style analysis, fact checks). Customer-facing copy names service providers by
   * category only, never by vendor or location (owner, Oct 2026). Be exact about retention: requests are sent with storage
   * off, but the provider's abuse monitoring may keep request data up to 30 days, and we have no zero-retention approval.
   */
  modelProvider: "Editing, style analysis and fact checks use an AI language-model provider's API with storage turned off. It doesn't train on API data by default, but our AI language-model provider may keep request data for up to 30 days for abuse monitoring under its own terms. We haven't been approved for zero data retention, so we don't claim it.",
  /** Service providers, by category (GDPR "categories of recipients"). content = receives your text to run a request. */
  processors: [
    { name: "Website hosting provider", purpose: "Hosts this website", content: false },
    { name: "Authentication and database provider", purpose: "Sign-in and the application database, encrypted at rest. Holds a job's text while it waits and runs (up to the 120-minute job deadline), and its result until delivered or 60 minutes pass, then deletes it", content: true },
    { name: "Cloud hosting and computing providers", purpose: "Run our API servers and, on rented servers, our rewriting and detection models. Text passes through them while a job runs. One computing provider we may use keeps a finished job's output for up to 30 minutes", content: true },
    { name: "AI language-model provider", purpose: "Editing, style analysis and fact checks, through its API with storage turned off. It may keep request data for up to 30 days for abuse monitoring under its own terms", content: true },
    { name: "Email delivery provider", purpose: "Sign-in, account and free-try emails", content: false },
    { name: "Payment processor", purpose: "Checkout, subscriptions and invoices. Holds your card details; we never see full card numbers", content: false },
  ],
  /** Analytics and advertising partners, by category. They load only with consent, only on marketing pages (pixelPaths). */
  advertising: [
    { name: "Analytics provider", purpose: "Count visits and see which pages help people decide" },
    { name: "Advertising platforms (search, social and video)", purpose: "Measure which ads lead to visits and sign-ups" },
  ],
  /** The one statement about where data is processed. Never name countries, regions or providers. */
  transfers: "Your data may be processed in countries other than yours, with safeguards the law requires.",
  /** Pixels may load only on these path prefixes, and only after consent. Never in /dashboard or auth pages' app areas. */
  pixelPaths: ["/", "/pricing", "/product", "/developers", "/guides", "/about", "/status", "/legal", "/signup", "/login"],
  refunds: "All payments are final. We don't offer refunds or credits for partial periods, unused words or downgrades, except where the law requires it.",
} as const;
