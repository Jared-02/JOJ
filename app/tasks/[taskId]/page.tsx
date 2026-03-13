"use client";

import { useState } from "react";
import Link from "next/link";

export default function TaskPage({ params }: { params: { taskId: string } }) {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const task = {
    id: "github-verified-commit-01",
    title: "完成一次 Verified GitHub Commit",
    description: "在你的 GitHub Public Repo 完成一次带有 Verified 绿色签名标签的 commit",
    requirements: [
      "commit 必须带有 Verified（已验证）绿色签名标签",
      "签名必须由你本人在本地完成，不能是 Github.com 网页自动签名",
      "签名 Email 必须是 Github 提供的 no-reply 隐私邮箱",
      "commit message 格式：SHA256(\"YYYY-MM-DD-username\")",
      "commit 变更需包含计算该 hash 的代码",
    ],
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);

    try {
      const res = await fetch("/api/judge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: params.taskId,
          submitData: url,
          taskType: "github_check",
        }),
      });

      const data = await res.json();
      setResult(data);
    } catch (error) {
      setResult({ error: "Submission failed" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <Link href="/" className="text-blue-600 hover:underline">
            ← Back to Tasks
          </Link>
        </div>
      </nav>

      <main className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-4">{task.title}</h1>
        <p className="text-gray-700 mb-6">{task.description}</p>

        <div className="bg-white p-6 rounded-lg shadow mb-6">
          <h2 className="text-xl font-semibold mb-4">Requirements</h2>
          <ul className="list-disc pl-6 space-y-2">
            {task.requirements.map((req, i) => (
              <li key={i} className="text-gray-700">
                {req}
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Submit</h2>
          <form onSubmit={handleSubmit}>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/username/repo/commit/abc123..."
              className="w-full px-4 py-2 border rounded mb-4"
              required
            />
            <button
              type="submit"
              disabled={loading}
              className="bg-blue-600 text-white px-6 py-2 rounded disabled:bg-gray-400"
            >
              {loading ? "Checking..." : "Submit"}
            </button>
          </form>

          {result && (
            <div className={`mt-6 p-4 rounded ${result.success ? "bg-green-50" : "bg-red-50"}`}>
              <h3 className="font-semibold mb-2">
                {result.success ? "✓ Accepted" : "✗ Wrong Answer"}
              </h3>
              {result.details && (
                <ul className="space-y-1 text-sm">
                  <li>Signature: {result.details.signatureValid ? "✓" : "✗"}</li>
                  <li>Email: {result.details.emailValid ? "✓" : "✗"}</li>
                  <li>Message: {result.details.messageValid ? "✓" : "✗"}</li>
                  <li>Code Change: {result.details.codeChangeValid ? "✓" : "✗"}</li>
                </ul>
              )}
              {result.errorMessage && (
                <p className="text-red-600 mt-2">{result.errorMessage}</p>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
