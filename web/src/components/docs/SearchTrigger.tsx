"use client";
import { Search } from "lucide-react";
import { openSearch } from "./SearchDialog";
import { Kbd } from "./Blocks";

/** Large hero search field that opens the ⌘K palette. */
export function SearchTrigger({ placeholder = "Search the docs…" }: { placeholder?: string }) {
  return (
    <button onClick={openSearch}
      className="group flex h-12 w-full max-w-[520px] items-center gap-3 rounded-2xl bg-white/[.05] px-4 text-left text-[15px] text-night-muted ring-1 ring-inset ring-white/10 backdrop-blur transition-all duration-300 hover:bg-white/[.08] hover:text-night-ink hover:ring-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      <Search className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
      <span className="flex-1 truncate">{placeholder}</span>
      <span className="hidden items-center gap-1 sm:flex"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
    </button>
  );
}
