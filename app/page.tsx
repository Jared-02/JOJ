import { getAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAllTasks, toPublicTaskSummary } from "@/lib/tasks";
import Link from "next/link";

export const dynamic = "force-dynamic";

function getDifficultyLabel(difficulty: string) {
  switch (difficulty) {
    case "challenge":
      return "Challenge";
    case "standard":
      return "Standard";
    default:
      return "Starter";
  }
}

export default async function HomePage() {
  const since = new Date(Date.now() - 1000 * 60 * 60 * 24);
  const session = await getAuthSession();
  const tasks = (await getAllTasks()).map(toPublicTaskSummary);

  const [completedTaskIds, totalCompletions, activeUsers24h, submissions24h] = await Promise.all([
    session?.user?.id
      ? prisma.taskCompletion.findMany({
          where: { userId: session.user.id },
          select: { taskId: true },
        })
      : Promise.resolve([]),
    prisma.taskCompletion.count(),
    prisma.submission.findMany({
      where: { createdAt: { gte: since } },
      distinct: ["userId"],
      select: { userId: true },
    }),
    prisma.submission.count({
      where: { createdAt: { gte: since } },
    }),
  ]);

  const completedSet = new Set(completedTaskIds.map((item) => item.taskId));

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 pb-12 pt-6 sm:px-6 lg:px-8">
        <header className="rounded-[36px] border border-white/70 bg-white/70 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)] backdrop-blur xl:p-8">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl space-y-5">
              <p className="inline-flex rounded-full border border-slate-900/10 bg-slate-950 px-4 py-1 text-xs font-semibold uppercase tracking-[0.32em] text-cyan-100">
                Self-hosted hacker OJ
              </p>
              <div className="space-y-4">
                <h1 className="max-w-xl text-4xl font-semibold leading-tight text-slate-950 md:text-6xl">
                  把算法题和真实工程动作放进同一个判题台。
                </h1>
                <p className="max-w-xl text-base leading-7 text-slate-600 md:text-lg">
                  Geek OJ 既能跑 Judge0 代码题，也能验证 GitHub 工程任务。每次通过，都会留下可追踪的提交记录和个人徽章。
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href={tasks[0] ? `/tasks/${tasks[0].id}` : "/profile"}
                  className="inline-flex items-center rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-cyan-700"
                >
                  Start a task
                </Link>
                {session ? (
                  <Link
                    href="/profile"
                    className="inline-flex items-center rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition hover:border-cyan-500 hover:text-cyan-700"
                  >
                    Open profile
                  </Link>
                ) : (
                  <Link
                    href="/api/auth/signin"
                    className="inline-flex items-center rounded-full border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition hover:border-cyan-500 hover:text-cyan-700"
                  >
                    Sign in with GitHub
                  </Link>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:w-[360px] lg:grid-cols-1">
              <article className="rounded-[28px] border border-cyan-200 bg-cyan-50/90 p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan-800">Tasks</p>
                <p className="mt-3 text-3xl font-semibold text-slate-950">{tasks.length}</p>
                <p className="mt-2 text-sm text-slate-600">工程题与代码题统一出现在同一任务流里。</p>
              </article>
              <article className="rounded-[28px] border border-amber-200 bg-amber-50/90 p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-800">Active 24h</p>
                <p className="mt-3 text-3xl font-semibold text-slate-950">{activeUsers24h.length}</p>
                <p className="mt-2 text-sm text-slate-600">过去 24 小时内提交过题目的活跃用户。</p>
              </article>
              <article className="rounded-[28px] border border-emerald-200 bg-emerald-50/90 p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-emerald-800">Completions</p>
                <p className="mt-3 text-3xl font-semibold text-slate-950">{totalCompletions}</p>
                <p className="mt-2 text-sm text-slate-600">24 小时提交 {submissions24h} 次，累计点亮 {totalCompletions} 次。</p>
              </article>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-white/80 bg-slate-950 px-5 py-4 text-sm text-slate-200">
            <div>
              {session ? `已登录为 @${session.user.username}` : "尚未登录，登录后即可记录通过历史和任务徽章。"}
            </div>
            <div className="flex flex-wrap gap-4 text-slate-300">
              {session ? <Link href="/api/auth/signout">Sign out</Link> : null}
              <Link href="/profile">Profile</Link>
            </div>
          </div>
        </header>

        <main className="mt-8 grid gap-5">
          {tasks.map((task) => {
            const completed = completedSet.has(task.id);

            return (
              <Link
                key={task.id}
                href={`/tasks/${task.id}`}
                className="group rounded-[32px] border border-white/70 bg-white/80 p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-[0_24px_50px_rgba(15,23,42,0.10)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">
                      <span>{task.type === "github_check" ? "Engineering" : "Code"}</span>
                      <span>•</span>
                      <span>{getDifficultyLabel(task.difficulty)}</span>
                      {task.badgeLabel ? (
                        <>
                          <span>•</span>
                          <span>{task.badgeLabel}</span>
                        </>
                      ) : null}
                    </div>
                    <div>
                      <h2 className="text-2xl font-semibold text-slate-950 transition group-hover:text-cyan-700">
                        {task.title}
                      </h2>
                      <p className="mt-2 max-w-3xl text-base leading-7 text-slate-600">{task.description}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                      {task.tags.map((tag) => (
                        <span key={tag} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-3">
                    <span
                      className={`rounded-full px-3 py-1 text-sm font-medium ${
                        completed
                          ? "border border-emerald-200 bg-emerald-100 text-emerald-900"
                          : "border border-slate-200 bg-slate-100 text-slate-700"
                      }`}
                    >
                      {completed ? "Completed" : "Open Task"}
                    </span>
                    <span className="text-sm font-medium text-cyan-700">View challenge →</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </main>
      </div>
    </div>
  );
}
