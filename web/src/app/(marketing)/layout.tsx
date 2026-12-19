import { Nav } from "@/components/site/Nav";
import { Footer } from "@/components/site/Footer";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Nav />
      <main id="main" className="flex-1 overflow-x-clip">{children}</main>
      <Footer />
    </div>
  );
}
