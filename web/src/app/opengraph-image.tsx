import { ogImage, ogSize, ogContentType } from "@/components/seo/og";
import { brand } from "@/lib/brand";

export const alt = `${brand.name}: less like AI, more like you`;
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ title: `Less like AI. More like you.`, accent: "you", subtitle: "Rewrite drafts toward a writer’s own voice with every fact checked, and see why text reads as machine-made." });
}
