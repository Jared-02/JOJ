import { getTaskById } from "@/lib/tasks";
import { validateGithubCommit } from "@/lib/validators/github-validator";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("validateGithubCommit", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("runs the changed file in seedbox after metadata checks pass", async () => {
    const task = await getTaskById("github-verified-commit-01");
    const expectedHash = createHash("sha256").update("2026-03-13-alice").digest("hex");
    const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = input.toString();

      if (url.includes("/commits/")) {
        return new Response(
          JSON.stringify({
            commit: {
              author: {
                email: "alice@users.noreply.github.com",
                date: "2026-03-13T08:00:00Z",
              },
              committer: {
                name: "alice",
              },
              message: 'SHA256("2026-03-13-alice")',
              verification: {
                verified: true,
                reason: "valid",
                signature: "-----BEGIN SSH SIGNATURE-----",
              },
            },
            author: {
              login: "alice",
            },
            committer: {
              login: "alice",
            },
            files: [
              {
                filename: "hash.py",
              },
            ],
          }),
          { status: 200 }
        );
      }

      if (url.includes("/contents/hash.py?ref=")) {
        expect(new Headers(init?.headers).get("Accept")).toBe("application/vnd.github.raw");

        return new Response(
          "import hashlib\nprint(hashlib.sha256(b'2026-03-13-alice').hexdigest())\n",
          { status: 200 }
        );
      }

      if (url === "https://api.github.com/repos/alice/demo") {
        return new Response(JSON.stringify({ private: false }), { status: 200 });
      }

      if (url.includes("/submissions?base64_encoded=false&wait=false")) {
        const body = JSON.parse(String(init?.body)) as {
          language_id: number;
          stdin: string;
          source_code: string;
        };

        expect(body.language_id).toBe(71);
        expect(body.stdin).toBe("");
        expect(body.source_code).toContain("hashlib.sha256");

        return new Response(JSON.stringify({ token: "judge-token" }), { status: 200 });
      }

      if (url.includes("/submissions/judge-token?")) {
        return new Response(
          JSON.stringify({
            token: "judge-token",
            status: {
              id: 3,
              description: "Accepted",
            },
            stdout: `${expectedHash}\n`,
            stderr: null,
            compile_output: null,
            message: null,
            time: "0.01",
            memory: 1200,
          }),
          { status: 200 }
        );
      }

      throw new Error(`Unexpected URL ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    expect(task?.type).toBe("github_check");

    const result = await validateGithubCommit(
      "https://github.com/alice/demo/commit/abcdef123456",
      "alice",
      task!
    );

    expect(result.success).toBe(true);
    expect(result.details.kind).toBe("github_check");
    expect(result.details.checks.every((check) => check.passed)).toBe(true);
    expect(result.details.checks.find((check) => check.key === "codeChange")?.detail).toContain("seedbox");
    expect(result.proofData?.executedFile).toBe("hash.py");
    expect(result.proofData?.executedLanguage).toBe("python");
    expect(result.proofData?.expectedOutput).toBe(expectedHash);
  });

  it("skips seedbox execution when earlier checks already fail", async () => {
    const task = await getTaskById("github-verified-commit-01");
    const fetchMock = vi.fn(async (input: string | URL) => {
      const url = input.toString();

      if (url.includes("/commits/")) {
        return new Response(
          JSON.stringify({
            commit: {
              author: {
                email: "someone@example.com",
                date: "2026-03-13T08:00:00Z",
              },
              committer: {
                name: "GitHub",
              },
              message: "not-correct",
              verification: {
                verified: true,
                reason: "valid",
                signature: "GitHub auto-generated signature",
              },
            },
            author: {
              login: "bob",
            },
            committer: {
              login: "web-flow",
            },
            files: [
              {
                filename: "hash.py",
              },
            ],
          }),
          { status: 200 }
        );
      }

      if (url === "https://api.github.com/repos/alice/demo") {
        return new Response(JSON.stringify({ private: false }), { status: 200 });
      }

      throw new Error(`Unexpected URL ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await validateGithubCommit(
      "https://github.com/alice/demo/commit/abcdef123456",
      "alice",
      task!
    );

    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("本地签名来源");
    expect(result.errorMessage).toContain("账号归属");
    expect(result.details.checks.some((check) => check.key === "codeChange")).toBe(false);
    expect(fetchMock.mock.calls.some(([input]) => input.toString().includes("/contents/"))).toBe(false);
    expect(fetchMock.mock.calls.some(([input]) => input.toString().includes("/submissions"))).toBe(false);
  });

  it("requires exactly one changed source file before sending code to seedbox", async () => {
    const task = await getTaskById("github-verified-commit-01");
    const fetchMock = vi.fn(async (input: string | URL) => {
      const url = input.toString();

      if (url.includes("/commits/")) {
        return new Response(
          JSON.stringify({
            commit: {
              author: {
                email: "alice@users.noreply.github.com",
                date: "2026-03-13T08:00:00Z",
              },
              committer: {
                name: "alice",
              },
              message: 'SHA256("2026-03-13-alice")',
              verification: {
                verified: true,
                reason: "valid",
                signature: "-----BEGIN SSH SIGNATURE-----",
              },
            },
            author: {
              login: "alice",
            },
            committer: {
              login: "alice",
            },
            files: [
              {
                filename: "hash.py",
              },
              {
                filename: "README.md",
              },
            ],
          }),
          { status: 200 }
        );
      }

      if (url === "https://api.github.com/repos/alice/demo") {
        return new Response(JSON.stringify({ private: false }), { status: 200 });
      }

      throw new Error(`Unexpected URL ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await validateGithubCommit(
      "https://github.com/alice/demo/commit/abcdef123456",
      "alice",
      task!
    );

    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("只修改 1 个文件");
    expect(result.details.checks.find((check) => check.key === "codeChange")?.passed).toBe(false);
    expect(fetchMock.mock.calls.some(([input]) => input.toString().includes("/contents/"))).toBe(false);
    expect(fetchMock.mock.calls.some(([input]) => input.toString().includes("/submissions"))).toBe(false);
  });
});
