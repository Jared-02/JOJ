import type { CodeLanguage } from "@/lib/tasks";

const languageIds: Record<CodeLanguage, number> = {
  c: 50,
  cpp: 54,
  java: 62,
  python: 71,
};

const processingStatuses = new Set([1, 2]);

type Judge0Status = {
  id: number;
  description: string;
};

export type Judge0Submission = {
  token: string;
  status: Judge0Status;
  stdout: string | null;
  stderr: string | null;
  compile_output: string | null;
  message: string | null;
  time: string | null;
  memory: number | null;
};

type WaitForJudge0ResultOptions = {
  maxAttempts?: number;
  intervalMs?: number;
  onStatusChange?: (status: Judge0Status) => void | Promise<void>;
};

type SubmitJudge0Params = {
  sourceCode: string;
  language: CodeLanguage;
  stdin: string;
  expectedOutput?: string;
  timeLimitSeconds: number;
  memoryLimitKb: number;
};

function getJudge0BaseUrl() {
  return (process.env.JUDGE0_API_URL ?? "http://localhost:2358").replace(/\/$/, "");
}

function shouldUsePerProcessLimits() {
  return process.env.JUDGE0_ENABLE_PER_PROCESS_LIMITS !== "false";
}

async function getSubmission(token: string) {
  const response = await fetch(
    `${getJudge0BaseUrl()}/submissions/${token}?base64_encoded=false&fields=token,status,stdout,stderr,compile_output,message,time,memory`,
    {
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(`Judge0 polling failed: ${response.status} ${response.statusText}`);
  }

  return (await response.json()) as Judge0Submission;
}

export async function submitJudge0({
  sourceCode,
  language,
  stdin,
  expectedOutput,
  timeLimitSeconds,
  memoryLimitKb,
}: SubmitJudge0Params) {
  const usePerProcessLimits = shouldUsePerProcessLimits();

  const response = await fetch(`${getJudge0BaseUrl()}/submissions?base64_encoded=false&wait=false`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    cache: "no-store",
    body: JSON.stringify({
      source_code: sourceCode,
      language_id: languageIds[language],
      stdin,
      ...(expectedOutput === undefined ? {} : { expected_output: expectedOutput }),
      cpu_time_limit: timeLimitSeconds,
      memory_limit: memoryLimitKb,
      // Judge0 1.13.x commonly runs on cgroup v2 hosts where --cg submissions fail.
      ...(usePerProcessLimits
        ? {
            enable_per_process_and_thread_time_limit: true,
            enable_per_process_and_thread_memory_limit: true,
          }
        : {}),
    }),
  });

  if (!response.ok) {
    throw new Error(`Judge0 submission failed: ${response.status} ${response.statusText}`);
  }

  const payload = (await response.json()) as { token?: string };

  if (!payload.token) {
    throw new Error("Judge0 did not return a submission token");
  }

  return payload.token;
}

export async function waitForJudge0Result(
  token: string,
  { maxAttempts = 90, intervalMs = 1000, onStatusChange }: WaitForJudge0ResultOptions = {}
) {
  let lastStatusId: number | null = null;
  let lastStatusDescription = "Unknown";

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const submission = await getSubmission(token);
    lastStatusDescription = submission.status.description;

    if (submission.status.id !== lastStatusId) {
      lastStatusId = submission.status.id;
      await onStatusChange?.(submission.status);
    }

    if (!processingStatuses.has(submission.status.id)) {
      return submission;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(`Judge0 timed out while waiting for execution result (last status: ${lastStatusDescription})`);
}
