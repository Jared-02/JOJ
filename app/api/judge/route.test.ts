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
});
