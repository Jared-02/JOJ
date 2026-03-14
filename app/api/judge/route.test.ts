import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getAuthSession = vi.fn();
const getTaskById = vi.fn();
const runGithubTask = vi.fn();
const runCodeTask = vi.fn();

const prisma = {
  taskCompletion: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  submission: {
    create: vi.fn(),
  },
};

vi.mock("@/lib/auth", () => ({
  getAuthSession,
}));

vi.mock("@/lib/tasks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/tasks")>();

  return {
    ...actual,
    getTaskById,
  };
});

vi.mock("@/lib/judging", () => ({
  runGithubTask,
  runCodeTask,
}));

vi.mock("@/lib/prisma", () => ({
  prisma,
}));

describe("POST /api/judge", () => {
  beforeEach(() => {
    getAuthSession.mockResolvedValue({ user: { id: "user-1", username: "alice" } });
    prisma.taskCompletion.findUnique.mockResolvedValue(null);
    prisma.taskCompletion.create.mockResolvedValue({ id: "completion-1" });
    prisma.submission.create.mockResolvedValue({ id: "submission-1" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("stores a successful github submission and completion", async () => {
    getTaskById.mockResolvedValue({
      id: "github-verified-commit-01",
      type: "github_check",
    });
    runGithubTask.mockResolvedValue({
      success: true,
      details: { kind: "github_check", checks: [] },
      proofData: { commitSha: "abc" },
    });

    const { POST } = await import("@/app/api/judge/route");
    const response = await POST(
      new Request("http://localhost/api/judge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: "github-verified-commit-01",
          submitData: "https://github.com/alice/repo/commit/abc",
        }),
      })
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.success).toBe(true);
    expect(prisma.submission.create).toHaveBeenCalled();
    expect(prisma.taskCompletion.create).toHaveBeenCalled();
  });

  it("rejects unauthenticated requests", async () => {
    getAuthSession.mockResolvedValue(null);

    const { POST } = await import("@/app/api/judge/route");
    const response = await POST(
      new Request("http://localhost/api/judge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: "github-verified-commit-01" }),
      })
    );

    expect(response.status).toBe(401);
  });

  it("streams judge progress when the client requests it", async () => {
    getTaskById.mockResolvedValue({
      id: "sum-two-integers-01",
      type: "code",
      config: {
        languages: ["python"],
      },
    });
    runCodeTask.mockImplementation(async (_task, _sourceCode, _language, onProgress) => {
      await onProgress?.({
        language: "python",
        passedCount: 1,
        totalCount: 2,
        cases: [
          {
            name: "sample-1",
            visibility: "visible",
            passed: true,
            status: "Accepted",
            time: "0.01",
            memory: 1200,
          },
        ],
        progressMessage: "样例 sample-1 通过",
      });

      return {
        success: true,
        status: "AC",
        details: {
          kind: "code",
          language: "python",
          passedCount: 2,
          totalCount: 2,
          cases: [
            {
              name: "sample-1",
              visibility: "visible",
              passed: true,
              status: "Accepted",
              time: "0.01",
              memory: 1200,
            },
            {
              name: "hidden-1",
              visibility: "hidden",
              passed: true,
              status: "Accepted",
              time: "0.01",
              memory: 1300,
            },
          ],
        },
      };
    });

    const { POST } = await import("@/app/api/judge/route");
    const response = await POST(
      new Request("http://localhost/api/judge", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson",
          "X-Judge-Stream": "1",
        },
        body: JSON.stringify({
          taskId: "sum-two-integers-01",
          sourceCode: "print(1 + 2)",
          language: "python",
        }),
      })
    );
    const body = await response.text();
    const events = body
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));

    expect(response.headers.get("Content-Type")).toContain("application/x-ndjson");
    expect(events[0].type).toBe("progress");
    expect(events[0].payload.pending).toBe(true);
    expect(events[0].payload.progressMessage).toContain("sample-1");
    expect(events.at(-1).type).toBe("result");
    expect(events.at(-1).payload.success).toBe(true);
  });
});
