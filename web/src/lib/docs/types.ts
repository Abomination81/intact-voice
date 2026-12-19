import type { ReactNode } from "react";

/** One H2 (or H3) section of a docs page. The TOC and search index are derived from these. */
export type DocSection = { id: string; title: string; level?: 2 | 3; body: ReactNode; keywords?: string };

/** Content for a hand-written page. Title, description and icon come from the nav registry (./nav). */
export type DocContent = { href: string; intro?: ReactNode; sections: DocSection[]; keywords?: string };
