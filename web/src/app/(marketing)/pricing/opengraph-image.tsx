import { ogImage, ogSize, ogContentType } from "@/components/seo/og";
import { money } from "@/components/pricing/format";
import { brand } from "@/lib/brand";
import { WEB_APP_ON_SALE, appPlans, price } from "@/lib/plans";

export const alt = `${brand.name} pricing`;
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return WEB_APP_ON_SALE
    ? ogImage({ eyebrow: "Pricing", title: `Web app from ${money(price(appPlans[0], "annual"))}/mo`, subtitle: "Paste a draft, rewrite it in your voice, check it, copy it out. API plans for pipelines. Annual billing gets 2 months free." })
    : ogImage({ eyebrow: "Pricing", title: `API plans, paid by the word`, subtitle: "Rewrite and Detect from one allowance. Annual billing gets 2 months free." });
}
