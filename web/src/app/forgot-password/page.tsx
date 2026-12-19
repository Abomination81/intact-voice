import { permanentRedirect } from "next/navigation";

/**
 * Retired: sign-in is Google, Microsoft or an email link, so there are no passwords to reset. Old emails and
 * bookmarks land on sign-in instead of a 404; any old one-time code in the query string is dropped.
 */
export default function RetiredPasswordPage() {
  permanentRedirect("/login");
}
