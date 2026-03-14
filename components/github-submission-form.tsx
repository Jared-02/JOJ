"use client";

import { useState } from "react";
import { ResultPanel } from "@/components/result-panel";
import { submitJudgeRequest } from "@/lib/judge-client";
import type { JudgeResponse } from "@/lib/judge-types";

type GithubSubmissionFormProps = {
  taskId: string;
  inputPlaceholder: string;
  canSubmit: boolean;
};

export function GithubSubmissionForm({
  taskId,
  inputPlaceholder,
  canSubmit,
}: GithubSubmissionFormProps) {
  const [commitUrl, setCommitUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<JudgeResponse | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canSubmit) {
      return;
    }

    setLoading(true);
    setResult({
      pending: true,
      status: "RUNNING",
      progressMessage: "正在读取 GitHub commit 并检查规则...",
      progressLog: ["正在读取 GitHub commit 并检查规则..."],
    });

    try {
      await submitJudgeRequest(
        {
          taskId,
          submitData: commitUrl,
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
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500">Submit Proof</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-900">提交 GitHub commit 链接</h2>
      </div>

      {!canSubmit ? (
        <div className="rounded-[24px] border border-amber-300 bg-amber-100/80 p-4 text-sm text-amber-950">
          请先使用 GitHub 登录，再提交 commit 链接。
        </div>
      ) : null}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <label className="block space-y-2">
          <span className="text-sm font-medium text-slate-700">Commit URL</span>
          <input
            type="url"
            value={commitUrl}
            onChange={(event) => setCommitUrl(event.target.value)}
            placeholder={inputPlaceholder}
            className="w-full rounded-[20px] border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white"
            required
            disabled={!canSubmit || loading}
          />
        </label>

        <button
          type="submit"
          disabled={!canSubmit || loading || !commitUrl.trim()}
          className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-400"
        >
          {loading ? "Checking..." : "Run Verification"}
        </button>
      </form>

      {result ? <ResultPanel result={result} /> : null}
    </div>
  );
}
