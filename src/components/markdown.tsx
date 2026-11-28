import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Renders admin-authored markdown (rules, FAQ). Raw HTML is not rendered. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-league">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}
