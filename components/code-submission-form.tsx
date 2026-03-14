"use client";

import { useMemo, useState } from "react";
import Editor from "@monaco-editor/react";
import { ResultPanel } from "@/components/result-panel";
import { submitJudgeRequest } from "@/lib/judge-client";
import type { JudgeResponse } from "@/lib/judge-types";

type CodeLanguage = "c" | "cpp" | "java" | "python";

type VisibleCase = {
  name: string;
  input: string;
  output: string;
};

type CodeSubmissionFormProps = {
  taskId: string;
  languages: CodeLanguage[];
  defaultLanguage: CodeLanguage;
  starterCode: Partial<Record<CodeLanguage, string>>;
  visibleCases: VisibleCase[];
  canSubmit: boolean;
};

const languageLabels: Record<CodeLanguage, string> = {
  c: "C",
  cpp: "C++17",
  java: "Java 17",
  python: "Python 3",
};

const monacoLanguages: Record<CodeLanguage, string> = {
  c: "c",
  cpp: "cpp",
  java: "java",
  python: "python",
};

export function CodeSubmissionForm({
  taskId,
  languages,
  defaultLanguage,
  starterCode,
  visibleCases,
  canSubmit,
}: CodeSubmissionFormProps) {
  const [language, setLanguage] = useState<CodeLanguage>(defaultLanguage);
  const [sourceCode, setSourceCode] = useState(starterCode[defaultLanguage] ?? "");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<JudgeResponse | null>(null);

  const currentMonacoLanguage = useMemo(() => monacoLanguages[language], [language]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canSubmit) {
      return;
    }

    setLoading(true);
    setResult({
      pending: true,
      status: "RUNNING",
      progressMessage: "已提交到判题队列，正在等待 Judge0 返回结果...",
      progressLog: ["已提交到判题队列，正在等待 Judge0 返回结果..."],
    });

    try {
      await submitJudgeRequest(
        {
          taskId,
          language,
          sourceCode,
        },
        {
          onUpdate: (payload) => {
            setResult(payload);
          },
        }
      );
    } catch (error) {
      setResult({
        error: error instanceof Error ? error.message : "提交失败，请稍后重试。",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 rounded-[32px] border border-slate-200 bg-white/90 p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500">Code Runner</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-900">编写并提交你的解法</h2>
        </div>

        <label className="space-y-2 text-sm font-medium text-slate-700">
          <span>Language</span>
          <select
            value={language}
            onChange={(event) => {
              const nextLanguage = event.target.value as CodeLanguage;
              setLanguage(nextLanguage);
              setSourceCode(starterCode[nextLanguage] ?? "");
            }}
            className="block rounded-full border border-slate-300 bg-slate-50 px-4 py-2 text-sm text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white"
            disabled={loading}
          >
            {languages.map((item) => (
              <option key={item} value={item}>
                {languageLabels[item]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!canSubmit ? (
        <div className="rounded-[24px] border border-amber-300 bg-amber-100/80 p-4 text-sm text-amber-950">
          请先使用 GitHub 登录，平台会把通过记录绑定到你的账号。
        </div>
      ) : null}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-slate-950 shadow-inner">
          <Editor
            height="420px"
            language={currentMonacoLanguage}
            value={sourceCode}
            onChange={(value) => setSourceCode(value ?? "")}
            theme="vs-dark"
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              padding: { top: 20, bottom: 20 },
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        </div>

        <button
          type="submit"
          disabled={!canSubmit || loading || !sourceCode.trim()}
          className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-400"
        >
          {loading ? "Judging..." : "Submit Solution"}
        </button>
      </form>

      <div className="grid gap-3 md:grid-cols-2">
        {visibleCases.map((item) => (
          <article key={item.name} className="rounded-[24px] border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">{item.name}</p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">Input</p>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-2xl bg-white p-3 text-xs text-slate-700">
              {item.input}
            </pre>
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">Output</p>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-2xl bg-white p-3 text-xs text-slate-700">
              {item.output}
            </pre>
          </article>
        ))}
      </div>

      {result ? <ResultPanel result={result} /> : null}
    </div>
  );
}
