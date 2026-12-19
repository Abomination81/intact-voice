import { ogImage, ogSize, ogContentType } from "@/components/seo/og";
import { brand } from "@/lib/brand";

export const alt = `${brand.name} API for developers`;
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ eyebrow: "Developers", title: "The rewrite and detection API.", subtitle: "Send a draft. Get it back in your writer’s voice, fact-checked and scored, on a signed webhook." });
}
