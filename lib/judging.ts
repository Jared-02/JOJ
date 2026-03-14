import { submitJudge0, waitForJudge0Result } from "@/lib/judge0";
import type { CodeLanguage, CodeTaskDefinition, GithubTaskDefinition, TaskCase } from "@/lib/tasks";
import { validateGithubCommit, type GithubValidationResult } from "@/lib/validators/github-validator";

type CodeCaseResult = {
  name: string;
  visibility: "visible" | "hidden";
  passed: boolean;
  status: string;
  time: string | null;
  memory: number | null;
};

export type CodeJudgeProgress = {
  language: CodeLanguage;
  passedCount: number;
  totalCount: number;
  cases: CodeCaseResult[];
  progressMessage: string;
};

export type CodeJudgeResult = {
  success: boolean;
  status: "AC" | "WA" | "CE" | "RE" | "TLE";
  details: {
    kind: "code";
    language: CodeLanguage;
    passedCount: number;
    totalCount: number;
    cases: CodeCaseResult[];
    failedCase?: {
      name: string;
      visibility: "visible" | "hidden";
      status: string;
      inputPreview?: string;
      expectedOutput?: string;
      actualOutput?: string | null;
      stderr?: string | null;
      compileOutput?: string | null;
      message?: string | null;
    };
  };
  errorMessage?: string;
};

export type JudgeTaskResult = GithubValidationResult | CodeJudgeResult;

function mapJudge0StatusToSubmission(statusId: number): CodeJudgeResult["status"] {
  switch (statusId) {
    case 3:
      return "AC";
    case 4:
      return "WA";
    case 5:
      return "TLE";
    case 6:
      return "CE";
    default:
      return "RE";
  }
}

function buildCodeFailureMessage(taskCase: TaskCase, visibility: "visible" | "hidden", status: string) {
  return visibility === "visible"
    ? `样例 ${taskCase.name} 未通过：${status}`
    : `隐藏用例 ${taskCase.name} 未通过：${status}`;
}

function buildCaseLabel(taskCase: TaskCase, visibility: "visible" | "hidden") {
  return visibility === "visible" ? `样例 ${taskCase.name}` : `隐藏用例 ${taskCase.name}`;
}

export async function runGithubTask(
  task: GithubTaskDefinition,
  submitData: string,
  username: string,
  onProgress?: (message: string) => void | Promise<void>
) {
  return validateGithubCommit(submitData, username, task, onProgress);
}

export async function runCodeTask(
  task: CodeTaskDefinition,
  sourceCode: string,
  language: CodeLanguage,
  onProgress?: (progress: CodeJudgeProgress) => void | Promise<void>
): Promise<CodeJudgeResult> {
  const cases = [
    ...task.config.visibleCases.map((item) => ({ ...item, visibility: "visible" as const })),
    ...task.config.hiddenCases.map((item) => ({ ...item, visibility: "hidden" as const })),
  ];
  const caseResults: CodeCaseResult[] = [];

  await onProgress?.({
    language,
    passedCount: 0,
    totalCount: cases.length,
    cases: [],
    progressMessage: "已提交到 Judge0，正在等待判题队列调度...",
  });

  for (const taskCase of cases) {
    const caseLabel = buildCaseLabel(taskCase, taskCase.visibility);

    await onProgress?.({
      language,
      passedCount: caseResults.filter((item) => item.passed).length,
      totalCount: cases.length,
      cases: [...caseResults],
      progressMessage: `正在评测 ${caseLabel}...`,
    });

    const token = await submitJudge0({
      sourceCode,
      language,
      stdin: taskCase.input,
      expectedOutput: taskCase.output,
      timeLimitSeconds: task.config.timeLimitSeconds,
      memoryLimitKb: task.config.memoryLimitKb,
    });
    const result = await waitForJudge0Result(token, {
      onStatusChange: async (status) => {
        await onProgress?.({
          language,
          passedCount: caseResults.filter((item) => item.passed).length,
          totalCount: cases.length,
          cases: [...caseResults],
          progressMessage: `${caseLabel}：Judge0 ${status.description}`,
        });
      },
    });
    const status = result.status.description;
    const passed = result.status.id === 3;

    caseResults.push({
      name: taskCase.name,
      visibility: taskCase.visibility,
      passed,
      status,
      time: result.time,
      memory: result.memory,
    });

    await onProgress?.({
      language,
      passedCount: caseResults.filter((item) => item.passed).length,
      totalCount: cases.length,
      cases: [...caseResults],
      progressMessage: passed ? `${caseLabel} 通过` : `${caseLabel} 失败：${status}`,
    });

    if (!passed) {
      return {
        success: false,
        status: mapJudge0StatusToSubmission(result.status.id),
        details: {
          kind: "code",
          language,
          passedCount: caseResults.filter((item) => item.passed).length,
          totalCount: cases.length,
          cases: caseResults,
          failedCase: {
            name: taskCase.name,
            visibility: taskCase.visibility,
            status,
            inputPreview: taskCase.visibility === "visible" ? taskCase.input : undefined,
            expectedOutput: taskCase.visibility === "visible" ? taskCase.output : undefined,
            actualOutput: result.stdout,
            stderr: result.stderr,
            compileOutput: result.compile_output,
            message: result.message,
          },
        },
        errorMessage: buildCodeFailureMessage(taskCase, taskCase.visibility, status),
      };
    }
  }

  return {
    success: true,
    status: "AC",
    details: {
      kind: "code",
      language,
      passedCount: caseResults.length,
      totalCount: cases.length,
      cases: caseResults,
    },
  };
}
