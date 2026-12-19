import { Body, Head, Html, Img, Preview } from "@react-email/components";
import type { ReactNode } from "react";
import { brand } from "@/lib/brand";
import { dataPolicy } from "@/lib/policy";
import { asset, c, font, origin, routes, url, type Product } from "./theme";
import { MsoClose, MsoOpen, tableProps } from "./ui";

/** Why the recipient gets this email. Drives the footer's last line. */
export type EmailKind = "security" | "billing" | "usage" | "account" | "onboarding" | "final" | "lifecycle";

export type FooterOptions = {
  email: string;
  kind: EmailKind;
  /** Which billing page to link to. Omit for account-level emails. */
  product?: Product;
  /** Follow-up emails (kind "lifecycle"): the signed one-click unsubscribe page. Required for them, linked first. */
  unsubscribeUrl?: string;
};

export const legalName = () => brand.legal.entity || brand.name;
/** Empty until the owner supplies a postal address; the line is left out rather than shown as a placeholder. */
export const legalAddress = () => brand.legal.mailingAddress || null;

/** One-line data-handling statement for every footer. Must match src/lib/policy.ts (and what the engine enforces). */
export const footerDataLine = `The text you send is deleted when processing finishes, and results are deleted once delivered or after ${dataPolicy.jobResultTtlMinutes} minutes.`;

export const footerReason = ({ email, kind }: FooterOptions) => {
  const who = `Sent to ${email}, the email on your ${brand.name} account.`;
  switch (kind) {
    case "usage":
      return `${who} You set usage alert thresholds on the Usage page of your dashboard.`;
    case "security":
    case "billing":
      return `${who} We send security and billing emails while your account is open.`;
    case "final":
      return `This is a one-time confirmation sent to ${email}. You won't get further emails from us.`;
    case "lifecycle":
      return `${who} You get a few emails while you get started, and they stop when you choose a plan. Unsubscribe any time with the link above; sign-in, billing and security emails still reach you.`;
    default:
      return who;
  }
};

export const footerLinks = (o: FooterOptions) =>
  o.kind === "lifecycle"
    ? [
        ...(o.unsubscribeUrl ? [{ label: "Unsubscribe", href: o.unsubscribeUrl }] : []),
        { label: "Plans", href: url(routes.appBilling) },
        { label: "Terms", href: url(routes.terms) },
        { label: "Privacy", href: url(routes.privacy) },
      ]
    : o.kind === "final"
    ? [{ label: "Terms", href: url(routes.terms) }, { label: "Privacy", href: url(routes.privacy) }]
    : [
        { label: "Billing", href: url(o.product === "api" ? routes.apiBilling : o.product === "app" ? routes.appBilling : routes.accountBilling) },
        { label: "Usage alerts", href: url(routes.notifications) },
        { label: "Terms", href: url(routes.terms) },
        { label: "Privacy", href: url(routes.privacy) },
      ];

function Footer(o: FooterOptions) {
  const small = { margin: "0 0 10px", fontFamily: font.body, fontSize: 13, lineHeight: "20px", color: c.muted } as const;
  const links = footerLinks(o);
  return (
    <td className="e-pad" style={{ padding: "28px 44px 0" }}>
      <p className="e-ink" style={{ ...small, color: c.ink, fontWeight: 600 }}>{footerDataLine}</p>
      <p className="e-muted" style={small}>
        Questions? Write to{" "}
        <a href={`mailto:${brand.supportEmail}`} className="e-link" style={{ color: c.blue }}>{brand.supportEmail}</a>.
      </p>
      <p className="e-muted" style={{ ...small, margin: "0 0 18px" }}>
        {links.map((l, i) => (
          <span key={l.label}>
            {i > 0 && <span style={{ color: c.faint }}>&nbsp;&nbsp;·&nbsp;&nbsp;</span>}
            <a href={l.href} target="_blank" rel="noopener" className="e-muted" style={{ color: c.muted, textDecoration: "underline" }}>{l.label}</a>
          </span>
        ))}
      </p>
      <p className="e-muted" style={{ ...small, fontSize: 12.5, lineHeight: "19px" }}>{footerReason(o)}</p>
      <p className="e-muted" style={{ ...small, fontSize: 12.5, lineHeight: "19px", margin: 0 }}>
        © {new Date().getUTCFullYear()} {legalName()}
        {legalAddress() && <><br />{legalAddress()}</>}
      </p>
    </td>
  );
}

/**
 * The frame every email shares: hidden preheader, logo row, white card, footer.
 * 600px max, centred; Outlook gets a fixed-width ghost table (see MsoOpen).
 */
export function Layout({ title, preheader, label, footer, children }: { title: string; preheader: string; label?: string; footer: FooterOptions; children: ReactNode }) {
  return (
    <Html lang="en" dir="ltr">
      <Head>
        <title>{title}</title>
      </Head>
      <Body id="body" className="e-page" style={{ margin: 0, padding: 0, backgroundColor: c.page, WebkitFontSmoothing: "antialiased" }}>
        <Preview>{preheader}</Preview>
        <table {...tableProps} className="e-page" style={{ backgroundColor: c.page }} {...({ bgcolor: c.page } as Record<string, string>)}>
          <tbody>
            <tr>
              <td align="center" className="e-wrap" style={{ padding: "32px 16px 48px" }}>
                <MsoOpen />
                <table {...tableProps} style={{ maxWidth: 600, margin: "0 auto", borderCollapse: "separate" }}>
                  <tbody>
                    {/* Logo row: the mark is an image (blue reads on light and dark); the name is live text so dark mode can recolour it. */}
                    <tr>
                      <td style={{ padding: "0 4px 18px" }}>
                        <table {...tableProps}>
                          <tbody>
                            <tr>
                              <td valign="middle">
                                <a href={origin} target="_blank" rel="noopener" style={{ textDecoration: "none" }}>
                                  <table {...tableProps} width="auto">
                                    <tbody>
                                      <tr>
                                        <td valign="middle" width={30} style={{ width: 30, paddingRight: 9 }}>
                                          <Img src={asset("mark@2x.png")} width={30} height={30} alt="" style={{ display: "block", width: 30, height: 30 }} />
                                        </td>
                                        <td valign="middle" className="e-ink" style={{ fontFamily: font.display, fontSize: 19, lineHeight: "30px", fontWeight: 800, letterSpacing: "-0.6px", color: c.ink, whiteSpace: "nowrap" }}>
                                          {brand.name}
                                        </td>
                                      </tr>
                                    </tbody>
                                  </table>
                                </a>
                              </td>
                              {label && (
                                <td valign="middle" align="right" className="e-muted" style={{ fontFamily: font.body, fontSize: 13, lineHeight: "30px", fontWeight: 500, color: c.muted, textAlign: "right", whiteSpace: "nowrap" }}>
                                  {label}
                                </td>
                              )}
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>
                    {/* Card */}
                    <tr>
                      <td className="e-card" {...({ bgcolor: c.card } as Record<string, string>)} style={{ backgroundColor: c.card, border: `1px solid ${c.line}`, borderRadius: 18 }}>
                        <table {...tableProps}>
                          <tbody>
                            <tr>
                              <td className="e-pad e-padt" style={{ padding: "40px 44px 36px" }}>
                                {children}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>
                    <tr>
                      <Footer {...footer} />
                    </tr>
                  </tbody>
                </table>
                <MsoClose />
              </td>
            </tr>
          </tbody>
        </table>
      </Body>
    </Html>
  );
}
