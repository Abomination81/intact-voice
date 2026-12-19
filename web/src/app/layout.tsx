import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Manrope } from "next/font/google";
import { brand } from "@/lib/brand";
import { defaultDescription, defaultTitle, siteUrl } from "@/lib/seo";
import { ConsentProvider } from "@/components/consent/ConsentProvider";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Brand display face: the IntactVoice wordmark is Manrope ExtraBold (globals.css reads --font-manrope).
const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], weight: ["500", "600", "700", "800"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: defaultTitle, template: `%s · ${brand.name}` },
  description: defaultDescription,
  applicationName: brand.name,
  manifest: "/site.webmanifest",
  icons: { icon: [{ url: "/favicon.ico" }, { url: "/favicon.svg", type: "image/svg+xml" }], apple: "/apple-touch-icon.png" },
  openGraph: { type: "website", siteName: brand.name, locale: "en_US", title: defaultTitle, description: defaultDescription },
  twitter: { card: "summary_large_image", title: defaultTitle, description: defaultDescription },
  formatDetection: { email: false, address: false, telephone: false },
};

export const viewport: Viewport = { themeColor: "#2B5BFF" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${manrope.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        {/* Cookie banner and consent-gated tags. Shows only on dataPolicy.pixelPaths; never in /dashboard, auth resets or /docs. */}
        <ConsentProvider />
      </body>
    </html>
  );
}
