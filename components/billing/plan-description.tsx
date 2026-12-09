import { MarkdownContent } from "@/components/ui/markdown-content";
import { RichTextRenderer } from "@/components/ui/rich-text/rich-text-renderer";
import { decodePlanDocument } from "@/lib/billing/plan-description";

export function PlanDescription({ description, rich, className = "" }: { description?: string; rich?: string | null; className?: string }) {
  const doc = decodePlanDocument(rich);
  if (!description && !doc) return null;
  return doc
    ? <div className={`min-w-0 text-sm ${className}`}><RichTextRenderer value={doc} className="text-sm leading-relaxed" /></div>
    : <MarkdownContent content={description ?? ""} variant="plan" className={className} />;
}
