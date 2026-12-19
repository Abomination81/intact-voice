import type { Metadata } from "next";
import { Editor } from "@/components/webapp/Editor";

export const metadata: Metadata = { title: "Editor" };

export default function EditorPage() {
  return <Editor />;
}
