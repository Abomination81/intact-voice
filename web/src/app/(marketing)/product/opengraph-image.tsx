import { ogImage, ogSize, ogContentType } from "@/components/seo/og";
import { brand } from "@/lib/brand";

export const alt = `${brand.name}: rewrite AI drafts in your voice`;
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ eyebrow: "Product", title: "Rewrite AI drafts. See the score.", subtitle: "Your voice, every fact kept, and the AI-detector score before and after." });
}
