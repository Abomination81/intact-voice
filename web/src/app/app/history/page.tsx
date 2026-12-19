import { permanentRedirect } from "next/navigation";

/** History became Activity (a metadata-only log): the web app never stores text. Old links land there. */
export default function HistoryRedirect() {
  permanentRedirect("/app/activity");
}
