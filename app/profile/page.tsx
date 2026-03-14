import { getAuthSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAllTasks } from "@/lib/tasks";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

function getStatusClass(status: string) {
  if (status === "AC") {
    return "border border-emerald-200 bg-emerald-100 text-emerald-900";
  }

  if (status === "CE") {
    return "border border-amber-200 bg-amber-100 text-amber-900";
  }

  return "border border-rose-200 bg-rose-100 text-rose-900";
}

export default async function ProfilePage() {
  const session = await getAuthSession();

  if (!session?.user?.id) {
    redirect("/api/auth/signin");
  }

  const [user, tasks] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      include: {
        completions: {
          orderBy: { createdAt: "desc" },
        },
        submissions: {
          orderBy: { createdAt: "desc" },
          take: 12,
        },
      },
    }),
    getAllTasks(),
  ]);

  if (!user) {
    redirect("/api/auth/signin");
  }

  const taskMap = new Map(tasks.map((task) => [task.id, task]));

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 lg:px-8">
      <div className="space-y-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-white/70 bg-white/70 px-5 py-4 shadow-sm backdrop-blur">
          <Link href="/" className="text-sm font-medium text-cyan-700 transition hover:text-cyan-900">
            ← Back to task board
          </Link>
          <div className="flex flex-wrap gap-4 text-sm text-slate-600">
            <Link href="/api/auth/signout">Sign out</Link>
          </div>
        </nav>

        <section className="rounded-[36px] border border-white/70 bg-white/80 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)] backdrop-blur xl:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-5">
              {user.avatarUrl ? (
                <Image
                  src={user.avatarUrl}
                  alt={user.username}
                  width={88}
                  height={88}
                  className="h-[88px] w-[88px] rounded-[28px] border border-white/80 object-cover shadow-sm"
                />
              ) : (
                <div className="flex h-[88px] w-[88px] items-center justify-center rounded-[28px] border border-white/80 bg-slate-950 text-2xl font-semibold text-white">
                  {user.username.slice(0, 2).toUpperCase()}
                </div>
              )}

              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500">Builder Profile</p>
                <h1 className="mt-2 text-4xl font-semibold text-slate-950">@{user.username}</h1>
                <p className="mt-2 text-sm text-slate-600">GitHub identity only, no email stored.</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <article className="rounded-[24px] border border-cyan-200 bg-cyan-50/90 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan-800">Completed</p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">{user.completions.length}</p>
              </article>
              <article className="rounded-[24px] border border-amber-200 bg-amber-50/90 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-800">Submissions</p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">{user.submissions.length}</p>
              </article>
              <article className="rounded-[24px] border border-emerald-200 bg-emerald-50/90 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-emerald-800">Badges</p>
                <p className="mt-2 text-3xl font-semibold text-slate-950">
                  {user.completions.filter((item) => taskMap.get(item.taskId)?.badgeLabel).length}
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="rounded-[32px] border border-white/70 bg-white/80 p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500">Task Badges</p>
              <h2 className="mt-2 text-2xl font-semibold text-slate-950">已点亮的徽章</h2>
            </div>
          </div>

          {user.completions.length === 0 ? (
            <p className="mt-5 text-sm text-slate-600">你还没有通过任何任务，先去首页挑一道题吧。</p>
          ) : (
            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {user.completions.map((completion) => {
                const task = taskMap.get(completion.taskId);
                const label = task?.badgeLabel ?? "Task Complete";
                const href = completion.proofUrl;
                const isExternal = href.startsWith("http://") || href.startsWith("https://");

                return (
                  <article
                    key={completion.id}
                    className="rounded-[28px] border border-slate-200 bg-slate-50 p-5"
                  >
                    <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">{label}</p>
                    <h3 className="mt-3 text-xl font-semibold text-slate-950">{task?.title ?? completion.taskId}</h3>
                    <p className="mt-2 text-sm text-slate-600">
                      {new Date(completion.createdAt).toLocaleString()}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3 text-sm">
                      <Link href={`/tasks/${completion.taskId}`} className="font-medium text-cyan-700">
                        Open task
                      </Link>
                      {isExternal ? (
                        <a href={href} target="_blank" rel="noreferrer" className="font-medium text-slate-700">
                          View proof
                        </a>
                      ) : (
                        <Link href={href} className="font-medium text-slate-700">
                          View proof
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-[32px] border border-white/70 bg-white/80 p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500">Recent Submissions</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-950">最近提交记录</h2>

          {user.submissions.length === 0 ? (
            <p className="mt-5 text-sm text-slate-600">还没有提交记录。</p>
          ) : (
            <div className="mt-5 space-y-3">
              {user.submissions.map((submission) => {
                const task = taskMap.get(submission.taskId);

                return (
                  <article
                    key={submission.id}
                    className="flex flex-col gap-4 rounded-[24px] border border-slate-200 bg-slate-50 p-4 md:flex-row md:items-center md:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="text-lg font-semibold text-slate-950">{task?.title ?? submission.taskId}</h3>
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusClass(submission.status)}`}>
                          {submission.status}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600">
                        {submission.taskType === "github_check"
                          ? "GitHub validation"
                          : `${submission.language ?? "unknown"} · code execution`}
                      </p>
                      <p className="text-sm text-slate-500">{new Date(submission.createdAt).toLocaleString()}</p>
                    </div>

                    <div className="flex flex-wrap gap-3 text-sm">
                      <Link href={`/tasks/${submission.taskId}`} className="font-medium text-cyan-700">
                        Open task
                      </Link>
                      {submission.taskType === "github_check" ? (
                        <a href={submission.submitData} target="_blank" rel="noreferrer" className="font-medium text-slate-700">
                          Open commit
                        </a>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
