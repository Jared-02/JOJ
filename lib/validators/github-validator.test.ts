import { getTaskById } from "@/lib/tasks";
import { validateGithubCommit } from "@/lib/validators/github-validator";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("validateGithubCommit", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("accepts a commit that satisfies the configured checks", async () => {
    const task = await getTaskById("github-verified-commit-01");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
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
                  patch: "+import hashlib\n+print(hashlib.sha256(b'test').hexdigest())",
                },
              ],
            }),
            { status: 200 }
          );
        }

        return new Response(JSON.stringify({ private: false }), { status: 200 });
      })
    );

    expect(task?.type).toBe("github_check");

    const result = await validateGithubCommit(
      "https://github.com/alice/demo/commit/abcdef123456",
      "alice",
      task!
    );

    expect(result.success).toBe(true);
    expect(result.details.kind).toBe("github_check");
    expect(result.details.checks.every((check) => check.passed)).toBe(true);
  });

  it("rejects web-flow signatures and wrong authors", async () => {
    const task = await getTaskById("github-verified-commit-01");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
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
              files: [],
            }),
            { status: 200 }
          );
        }

        return new Response(JSON.stringify({ private: false }), { status: 200 });
      })
    );

    const result = await validateGithubCommit(
      "https://github.com/alice/demo/commit/abcdef123456",
      "alice",
      task!
    );

    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("本地签名来源");
    expect(result.errorMessage).toContain("账号归属");
  });
});
