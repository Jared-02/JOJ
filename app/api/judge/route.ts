import { getAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { codeLanguageSchema, getTaskById } from "@/lib/tasks";
import { runCodeTask, runGithubTask, type CodeJudgeResult, type JudgeTaskResult } from "@/lib/judging";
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

    const existingCompletion = await prisma.taskCompletion.findUnique({
      where: {
        userId_taskId: {
          userId: session.user.id,
          taskId: task.id,
        },
      },
    });

    let result: JudgeTaskResult | NextResponse;

    if (task.type === "github_check") {
      const submitData = payload.submitData?.trim();

      if (!submitData) {
        return NextResponse.json({ error: "GitHub task requires a commit URL" }, { status: 400 });
      }

      result = await runGithubTask(task, submitData, session.user.username);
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

      result = await runCodeTask(task, payload.sourceCode, payload.language);
    }

    if (result instanceof NextResponse) {
      return result;
    }

    const submissionInput = task.type === "github_check" ? payload.submitData?.trim() ?? "" : payload.sourceCode ?? "";
    const submission = await prisma.submission.create({
      data: {
        userId: session.user.id,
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
            userId: session.user.id,
            taskId: task.id,
            proofUrl:
              task.type === "github_check"
                ? payload.submitData?.trim() ?? ""
                : buildCompletionProofUrl(task.id, submission.id),
            proofData: completionProofData,
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          alreadyCompleted = true;
        } else {
          throw error;
        }
      }
    }

    return NextResponse.json({
      success: result.success,
      submissionId: submission.id,
      taskId: task.id,
      status: getSubmissionStatus(result),
      alreadyCompleted,
      details: result.details,
      errorMessage: result.errorMessage,
    });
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
