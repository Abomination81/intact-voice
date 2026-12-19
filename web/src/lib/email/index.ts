/**
 * Transactional email: `renderEmail(template, props)` → { subject, preheader, html, text },
 * `sendEmail({ to, template, props })`, and the template registry. Server only. See EMAILS.md.
 */
export { renderEmail, type RenderedEmail } from "./render";
export { sendEmail, sender, type SendOptions, type SendResult } from "./send";
export { templates, templateIds, getTemplate, demoEntries, type TemplateId, type TemplateProps } from "./registry";
