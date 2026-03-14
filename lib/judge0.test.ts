import { submitJudge0, waitForJudge0Result } from "@/lib/judge0";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("judge0 client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps polling until Judge0 returns a terminal status", async () => {
    const statusChanges: string[] = [];
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            token: "judge-token",
            status: { id: 1, description: "In Queue" },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            token: "judge-token",
            status: { id: 2, description: "Processing" },
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            token: "judge-token",
            status: { id: 3, description: "Accepted" },
            stdout: "3\n",
            stderr: null,
            compile_output: null,
            message: null,
            time: "0.01",
            memory: 1200,
          }),
          { status: 200 }
        )
      );

    vi.stubGlobal("fetch", fetchMock);

    const result = await waitForJudge0Result("judge-token", {
      maxAttempts: 5,
      intervalMs: 0,
      onStatusChange: (status) => {
        statusChanges.push(status.description);
      },
    });

    expect(result.status.id).toBe(3);
    expect(statusChanges).toEqual(["In Queue", "Processing", "Accepted"]);
  });

  it("includes the last Judge0 status in timeout errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            token: "judge-token",
            status: { id: 2, description: "Processing" },
            stdout: null,
            stderr: null,
            compile_output: null,
            message: null,
            time: null,
            memory: null,
          }),
          { status: 200 }
        )
      )
    );

    await expect(
      waitForJudge0Result("judge-token", {
        maxAttempts: 2,
        intervalMs: 0,
      })
    ).rejects.toThrow("last status: Processing");
  });

  it("enables per-process limits by default for cgroup v2 compatibility", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ token: "judge-token" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const token = await submitJudge0({
      sourceCode: "print(1)",
      language: "python",
      stdin: "",
      timeLimitSeconds: 2,
      memoryLimitKb: 131072,
    });

    expect(token).toBe("judge-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const firstCall = fetchMock.mock.calls.at(0) as [unknown, RequestInit] | undefined;
    const requestInit = firstCall?.[1] as RequestInit;
    const body = JSON.parse(String(requestInit.body)) as Record<string, unknown>;

    expect(body.language_id).toBe(71);
    expect(body.source_code).toBe("print(1)");
    expect(body.enable_per_process_and_thread_time_limit).toBe(true);
    expect(body.enable_per_process_and_thread_memory_limit).toBe(true);
  });

  it("wraps Java submissions with capped JVM scripts", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ token: "judge-token" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await submitJudge0({
      sourceCode: "public class Main { public static void main(String[] args) { System.out.println(3); } }",
      language: "java",
      stdin: "",
      expectedOutput: "3\n",
      timeLimitSeconds: 2,
      memoryLimitKb: 131072,
    });

    const firstCall = fetchMock.mock.calls.at(0) as [unknown, RequestInit] | undefined;
    const requestInit = firstCall?.[1] as RequestInit;
    const body = JSON.parse(String(requestInit.body)) as Record<string, unknown>;
    const archivePreview = Buffer.from(String(body.additional_files), "base64").toString("utf8");

    expect(body.language_id).toBe(89);
    expect(body.memory_limit).toBe(512000);
    expect(body.source_code).toBeUndefined();
    expect(body.additional_files).toEqual(expect.any(String));
    expect(archivePreview).toContain("Main.java");
    expect(archivePreview).toContain("javac -J-Xms16m -J-Xmx64m");
    expect(archivePreview).toContain("java -Xms16m -Xmx128m");
  });
});
