import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { PrismaClient } from "@prisma/client";
import { validateGithubCommit } from "@/lib/validators/github-validator";

const prisma = new PrismaClient();

export async function POST(req: NextRequest) {
  const session = await getServerSession();

  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { taskId, submitData, taskType } = await req.json();

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const existingCompletion = await prisma.taskCompletion.findUnique({
    where: {
      userId_taskId: {
        userId: user.id,
        taskId,
      },
    },
  });

  if (existingCompletion) {
    return NextResponse.json(
      { error: "Task already completed" },
      { status: 400 }
    );
  }

  let result;
  if (taskType === "github_check") {
    result = await validateGithubCommit(submitData, user.username);
  } else {
    return NextResponse.json(
      { error: "Unsupported task type" },
      { status: 400 }
    );
  }

  const submission = await prisma.submission.create({
    data: {
      userId: user.id,
      taskId,
      taskType,
      status: result.success ? "AC" : "WA",
      submitData,
      resultDetail: result.details,
      errorMessage: result.errorMessage,
    },
  });

  if (result.success && result.proofData) {
    await prisma.taskCompletion.create({
      data: {
        userId: user.id,
        taskId,
        proofUrl: submitData,
        proofData: result.proofData,
      },
    });
  }

  return NextResponse.json({
    success: result.success,
    submissionId: submission.id,
    details: result.details,
    errorMessage: result.errorMessage,
  });
}
