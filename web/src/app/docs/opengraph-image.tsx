import { ogImage, ogSize, ogContentType } from "@/components/seo/og";
import { brand } from "@/lib/brand";

export const alt = `${brand.name} documentation`;
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ eyebrow: "Docs", title: `Build with ${brand.name}`, subtitle: "Guides, concepts and the full API reference for Rewrite, Detect and Voices." });
}
