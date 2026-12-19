import "server-only";
import { codeToHtml } from "shiki";

export type Lang = "bash" | "ts" | "python" | "json" | "http";
export async function highlight(code: string, lang: Lang, theme: "dark" | "light" = "dark") {
  return codeToHtml(code.trim(), {
    lang: lang === "http" ? "bash" : lang,
    theme: theme === "dark" ? "github-dark-default" : "github-light-default",
  });
}
