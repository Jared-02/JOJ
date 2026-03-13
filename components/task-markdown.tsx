import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type TaskMarkdownProps = {
  content: string;
};

export function TaskMarkdown({ content }: TaskMarkdownProps) {
  return (
    <div className="space-y-4 rounded-[32px] border border-slate-200 bg-white/90 p-6 shadow-sm">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h2 className="text-2xl font-semibold text-slate-900">{children}</h2>,
          h2: ({ children }) => <h3 className="pt-2 text-xl font-semibold text-slate-900">{children}</h3>,
          p: ({ children }) => <p className="leading-7 text-slate-700">{children}</p>,
          ul: ({ children }) => <ul className="list-disc space-y-2 pl-5 text-slate-700">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal space-y-2 pl-5 text-slate-700">{children}</ol>,
          li: ({ children }) => <li className="leading-7">{children}</li>,
          code: ({ className, children }) =>
            !className ? (
              <code className="rounded bg-slate-950 px-1.5 py-0.5 text-sm text-amber-200">{children}</code>
            ) : (
              <code className="block overflow-x-auto rounded-[24px] bg-slate-950 p-4 text-sm text-slate-100">
                {children}
              </code>
            ),
          pre: ({ children }) => <>{children}</>,
          strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
