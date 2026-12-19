import "server-only";
import { render } from "@react-email/render";
import { createElement, type ReactElement } from "react";
import { headCss } from "@/emails/components/theme";
import { getTemplate, type TemplateId, type TemplateProps } from "./registry";

export type RenderedEmail = { subject: string; preheader: string; html: string; text: string };

/** Extra <head> markup React can't express: Outlook conditional comments, color-scheme metas, the web font. */
const HEAD = `
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<style>table,td,div,p,a,span,h1,h2,pre{font-family:'Segoe UI',Arial,sans-serif !important}pre{font-family:Consolas,monospace !important}</style><![endif]-->
<!--[if !mso]><!--><link href="https://fonts.googleapis.com/css2?family=Manrope:wght@700;800&display=swap" rel="stylesheet"><!--<![endif]-->
<style>${headCss.replace(/\n\s*/g, "")}</style>`;

function finish(html: string) {
  return html
    .replace(/<html([^>]*)>/, '<html$1 xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">')
    .replace("</head>", `${HEAD}</head>`)
    .replace(/<i data-mso="open" data-w="(\d+)"><\/i>/g, '<!--[if mso]><table role="presentation" width="$1" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->')
    .replace(/<i data-mso="close"><\/i>/g, "<!--[if mso]></td></tr></table><![endif]-->")
    .replace(/<!--\/?\$-->|<!--(html|head|body)-->/g, "");
}

/**
 * Render a template to a ready-to-send email: subject, HTML (inlined styles, dark-mode and Outlook support)
 * and the hand-written plain-text part.
 */
export async function renderEmail<K extends TemplateId>(template: K, props: TemplateProps<K>): Promise<RenderedEmail> {
  const def = getTemplate(template);
  const html = finish(await render(createElement(def.Component as (p: object) => ReactElement, props as object)));
  return { subject: def.subject(props), preheader: def.preheader(props), html, text: def.text(props) };
}

/** Swap absolute image URLs for local ones, so the preview tool shows images before the domain is live. */
export const localizeAssets = (html: string, origin: string) => html.split(`${origin}/brand/email/`).join("/brand/email/");
