import { DocsShell } from "@/components/docs/docs-shell";
import { getDocsNavigation } from "@/lib/docs";
import "./docs.css";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <DocsShell navigation={getDocsNavigation()}>{children}</DocsShell>;
}
