import React from "react";
import type { JudgeResponse } from "@/lib/judge-types";

type ResultPanelProps = {
  result: JudgeResponse;
};

function renderTextBlock(label: string, value?: string | null) {
  if (!value) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-950/5 p-3">
      <p className="text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">{label}</p>
      <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words text-sm text-slate-700">
        {value}
      </pre>
    </div>
  );
}

export function ResultPanel({ result }: ResultPanelProps) {
  const success = result.success === true;
  const pending = result.pending === true;

  const heading = pending
    ? "Judging..."
    : success
      ? "Accepted"
      : result.error
        ? "Request Failed"
        : result.status ?? "Wrong Answer";

  const panelClass = pending
    ? "border-cyan-300 bg-cyan-50/90"
    : success
      ? "border-emerald-300 bg-emerald-50/90"
      : "border-rose-300 bg-rose-50/90";

  return (
    <section className={`rounded-[28px] border p-5 shadow-sm ${panelClass}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          {pending ? (
            <span
              aria-label="Judging in progress"
              className="mt-1 h-5 w-5 animate-spin rounded-full border-2 border-cyan-600 border-t-transparent"
            />
          ) : null}
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500">Judge Result</p>
            <h3 className="mt-1 text-xl font-semibold text-slate-900">{heading}</h3>
            {result.progressMessage ? <p className="mt-2 text-sm text-slate-700">{result.progressMessage}</p> : null}
          </div>
        </div>
        {result.status ? (
          <span className="rounded-full border border-slate-900/10 bg-white/80 px-3 py-1 text-sm font-medium text-slate-700">
            {result.status}
          </span>
        ) : null}
      </div>

      {result.alreadyCompleted ? (
        <p className="mt-4 rounded-2xl border border-amber-300 bg-amber-100/80 px-4 py-3 text-sm text-amber-900">
          你已经通过过这道题了，这次提交仍然会保留在历史记录中。
        </p>
      ) : null}

      {result.error ? <p className="mt-4 text-sm text-rose-700">{result.error}</p> : null}
      {result.errorMessage ? <p className="mt-4 text-sm text-slate-700">{result.errorMessage}</p> : null}

      {result.progressLog && result.progressLog.length > 1 ? (
        <div className="mt-4 rounded-2xl border border-white/70 bg-white/70 p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">Progress</p>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">
            {result.progressLog.slice(-4).map((entry, index) => (
              <li key={`${index}-${entry}`}>{entry}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.details?.kind === "github_check" ? (
        <div className="mt-5 space-y-3">
          {result.details.commit ? (
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 text-sm text-slate-700">
              <p className="font-semibold text-slate-900">{result.details.commit.repo}</p>
              <p className="mt-1 break-all text-slate-600">{result.details.commit.sha}</p>
              <p className="mt-2 break-words">{result.details.commit.message}</p>
            </div>
          ) : null}
          <ul className="space-y-3">
            {result.details.checks.map((check) => (
              <li key={check.key} className="rounded-2xl border border-white/70 bg-white/80 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-900">{check.label}</span>
                  <span className={check.passed ? "text-emerald-700" : "text-rose-700"}>
                    {check.passed ? "PASS" : "FAIL"}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-600">{check.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.details?.kind === "code" ? (
        <div className="mt-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 text-sm text-slate-700">
            <p>
              通过 {result.details.passedCount} / {result.details.totalCount} 个测试点 · 语言 {result.details.language}
            </p>
          </div>
          <ul className="grid gap-3 md:grid-cols-2">
            {result.details.cases.map((item) => (
              <li key={`${item.visibility}-${item.name}`} className="rounded-2xl border border-white/70 bg-white/80 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-900">
                    {item.name} · {item.visibility === "visible" ? "sample" : "hidden"}
                  </span>
                  <span className={item.passed ? "text-emerald-700" : "text-rose-700"}>
                    {item.passed ? "PASS" : item.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  time {item.time ?? "-"}s · memory {item.memory ?? "-"} KB
                </p>
              </li>
            ))}
          </ul>

          {result.details.failedCase ? (
            <div className="space-y-3 rounded-[28px] border border-slate-200 bg-white/80 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  首个失败测试点：{result.details.failedCase.name} ({result.details.failedCase.visibility})
                </p>
                <p className="mt-1 text-sm text-slate-600">状态：{result.details.failedCase.status}</p>
              </div>
              {renderTextBlock("Input", result.details.failedCase.inputPreview)}
              {renderTextBlock("Expected", result.details.failedCase.expectedOutput)}
              {renderTextBlock("Actual", result.details.failedCase.actualOutput)}
              {renderTextBlock("Stderr", result.details.failedCase.stderr)}
              {renderTextBlock("Compile Output", result.details.failedCase.compileOutput)}
              {renderTextBlock("Message", result.details.failedCase.message)}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
