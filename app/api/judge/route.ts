import { getAuthSession } from "@/lib/auth";
import type { JudgeResponse, JudgeStreamEvent } from "@/lib/judge-types";
import { prisma } from "@/lib/prisma";
import { codeLanguageSchema, getTaskById, type CodeTaskDefinition, type GithubTaskDefinition } from "@/lib/tasks";
import {
  runCodeTask,
  runGithubTask,
  type CodeJudgeProgress,
  type CodeJudgeResult,
  type JudgeTaskResult,
} from "@/lib/judging";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";

export const dynamic = "force-dynamic";

const judgeRequestSchema = z.object({
  taskId: z.string().min(1),
  submitData: z.string().optional(),
  sourceCode: z.string().optional(),
  language: codeLanguageSchema.optional(),
});

function buildCompletionProofUrl(taskId: string, submissionId: string) {
  return `/tasks/${taskId}?submission=${submissionId}`;
}

function getSubmissionStatus(result: JudgeTaskResult) {
  if (result.success) {
    return "AC";
  }

  return "status" in result ? result.status : "WA";
}

function isStreamRequest(request: Request) {
  const accept = request.headers.get("accept") ?? "";
  return request.headers.get("x-judge-stream") === "1" || accept.includes("application/x-ndjson");
}

function buildGithubPendingResponse(progressMessage: string): JudgeResponse {
  return {
    pending: true,
    status: "RUNNING",
    progressMessage,
  };
}

function buildCodePendingResponse(progress: CodeJudgeProgress): JudgeResponse {
  return {
    pending: true,
    status: "RUNNING",
    progressMessage: progress.progressMessage,
    details: {
      kind: "code",
      language: progress.language,
      passedCount: progress.passedCount,
      totalCount: progress.totalCount,
      cases: progress.cases,
    },
  };
}

async function buildJudgeResponse({
  task,
  payload,
  userId,
  username,
  existingCompletion,
  reportProgress,
}: {
  task: Awaited<ReturnType<typeof getTaskById>>;
  payload: z.infer<typeof judgeRequestSchema>;
  userId: string;
  username: string;
  existingCompletion: Awaited<ReturnType<typeof prisma.taskCompletion.findUnique>>;
  reportProgress?: (update: JudgeResponse) => void | Promise<void>;
}): Promise<JudgeResponse> {
  if (!task) {
    throw new Error("Task not found");
  }

  let result: JudgeTaskResult;

  if (task.type === "github_check") {
    const submitData = payload.submitData?.trim() ?? "";

    await reportProgress?.(buildGithubPendingResponse("正在读取 GitHub commit 并校验规则..."));
    result = await runGithubTask(
      task as GithubTaskDefinition,
      submitData,
      username,
      async (progressMessage) => {
        await reportProgress?.(buildGithubPendingResponse(progressMessage));
      }
    );
  } else {
    result = await runCodeTask(
      task as CodeTaskDefinition,
      payload.sourceCode ?? "",
      payload.language!,
      async (progress) => {
        await reportProgress?.(buildCodePendingResponse(progress));
      }
    );
  }

  const submissionInput = task.type === "github_check" ? payload.submitData?.trim() ?? "" : payload.sourceCode ?? "";
  const submission = await prisma.submission.create({
    data: {
      userId,
      taskId: task.id,
      taskType: task.type,
      status: getSubmissionStatus(result),
      submitData: submissionInput,
      language: task.type === "code" ? payload.language : null,
      resultDetail: result.details as Prisma.InputJsonValue,
      errorMessage: result.errorMessage,
    },
  });

  let alreadyCompleted = Boolean(existingCompletion);

  if (result.success && !existingCompletion) {
    const completionProofData =
      task.type === "github_check"
        ? (("proofData" in result
            ? result.proofData
            : {
                commitUrl: payload.submitData?.trim() ?? "",
              }) as Prisma.InputJsonValue)
        : ({
            submissionId: submission.id,
            language: payload.language,
            passedCount: (result as CodeJudgeResult).details.passedCount,
            totalCount: (result as CodeJudgeResult).details.totalCount,
          } as Prisma.InputJsonValue);

    try {
      await prisma.taskCompletion.create({
        data: {
          userId,
          taskId: task.id,
          proofUrl:
            task.type === "github_check"
              ? payload.submitData?.trim() ?? ""
              : buildCompletionProofUrl(task.id, submission.id),
          proofData: completionProofData,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        alreadyCompleted = true;
      } else {
        throw error;
      }
    }
  }

  return {
    pending: false,
    success: result.success,
    submissionId: submission.id,
    taskId: task.id,
    status: getSubmissionStatus(result),
    alreadyCompleted,
    details: result.details,
    errorMessage: result.errorMessage,
  };
}

function buildStreamEvent(type: JudgeStreamEvent["type"], payload: JudgeResponse) {
  return JSON.stringify({ type, payload } satisfies JudgeStreamEvent).concat("\n");
}

function createJudgeStreamResponse(executor: (reportProgress: (update: JudgeResponse) => Promise<void>) => Promise<JudgeResponse>) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const reportProgress = async (update: JudgeResponse) => {
        controller.enqueue(encoder.encode(buildStreamEvent("progress", update)));
      };

      try {
        const finalPayload = await executor(reportProgress);
        controller.enqueue(encoder.encode(buildStreamEvent("result", finalPayload)));
      } catch (error) {
        const message = error instanceof Error ? error.message : "Judge service failed";
        controller.enqueue(
          encoder.encode(
            buildStreamEvent("result", {
              pending: false,
              status: "ERROR",
              error: message,
            })
          )
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST(request: Request) {
  const session = await getAuthSession();

  if (!session?.user?.id || !session.user.username) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const payload = judgeRequestSchema.parse(await request.json());
    const task = await getTaskById(payload.taskId);

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    if (task.type === "github_check") {
      const submitData = payload.submitData?.trim();

      if (!submitData) {
        return NextResponse.json({ error: "GitHub task requires a commit URL" }, { status: 400 });
      }
    } else {
      if (!payload.sourceCode?.trim() || !payload.language) {
        return NextResponse.json(
          { error: "Code task requires source code and language" },
          { status: 400 }
        );
      }

      if (!task.config.languages.includes(payload.language)) {
        return NextResponse.json({ error: "Unsupported language for this task" }, { status: 400 });
      }
    }

    const existingCompletion = await prisma.taskCompletion.findUnique({
      where: {
        userId_taskId: {
          userId: session.user.id,
          taskId: task.id,
        },
      },
    });

    if (isStreamRequest(request)) {
      return createJudgeStreamResponse((reportProgress) =>
        buildJudgeResponse({
          task,
          payload,
          userId: session.user.id,
          username: session.user.username,
          existingCompletion,
          reportProgress,
        })
      );
    }

    const response = await buildJudgeResponse({
      task,
      payload,
      userId: session.user.id,
      username: session.user.username,
      existingCompletion,
    });

    return NextResponse.json(response);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: "Invalid submission payload",
          issues: error.flatten(),
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Judge service failed",
      },
      { status: 500 }
    );
  }
}
