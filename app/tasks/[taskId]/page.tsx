import { CodeSubmissionForm } from "@/components/code-submission-form";
import { GithubSubmissionForm } from "@/components/github-submission-form";
import { TaskMarkdown } from "@/components/task-markdown";
import { getAuthSession } from "@/lib/auth";
import { getPublicTaskDetail } from "@/lib/tasks";
import Link from "next/link";
import { notFound } from "next/navigation";

type TaskPageProps = {
  params: Promise<{
    taskId: string;
  }>;
};

export async function generateMetadata({ params }: TaskPageProps) {
  const { taskId } = await params;
  const task = await getPublicTaskDetail(taskId);

  return {
    title: task?.title ?? "Task",
    description: task?.description ?? "Geek OJ task page",
  };
}

export default async function TaskPage({ params }: TaskPageProps) {
  const { taskId } = await params;
  const [session, task] = await Promise.all([getAuthSession(), getPublicTaskDetail(taskId)]);

  if (!task) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 lg:px-8">
      <div className="space-y-6">
        <nav className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-white/70 bg-white/70 px-5 py-4 shadow-sm backdrop-blur">
          <Link href="/" className="text-sm font-medium text-cyan-700 transition hover:text-cyan-900">
            ← Back to task board
          </Link>
          <div className="flex flex-wrap gap-4 text-sm text-slate-600">
            <Link href="/profile">Profile</Link>
            {session ? <Link href="/api/auth/signout">Sign out</Link> : <Link href="/api/auth/signin">Sign in</Link>}
          </div>
        </nav>

        <section className="rounded-[36px] border border-white/70 bg-white/80 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)] backdrop-blur xl:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl space-y-4">
              <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">
                <span>{task.type === "github_check" ? "Engineering validation" : "Code challenge"}</span>
                <span>•</span>
                <span>{task.difficulty}</span>
                {task.badgeLabel ? (
                  <>
                    <span>•</span>
                    <span>{task.badgeLabel}</span>
                  </>
                ) : null}
              </div>
              <div>
                <h1 className="text-4xl font-semibold text-slate-950 md:text-5xl">{task.title}</h1>
                <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600 md:text-lg">{task.description}</p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                {task.tags.map((tag) => (
                  <span key={tag} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <aside className="w-full max-w-sm rounded-[28px] border border-slate-200 bg-slate-950 p-5 text-slate-100">
              <p className="text-xs font-semibold uppercase tracking-[0.32em] text-cyan-200">Checklist</p>
              <ul className="mt-4 space-y-3 text-sm leading-6 text-slate-200">
                {task.requirements.map((requirement) => (
                  <li key={requirement} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                    {requirement}
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        </section>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)]">
          <div className="space-y-6">
            {task.markdown ? <TaskMarkdown content={task.markdown} /> : null}
          </div>

          <div className="space-y-6">
            {task.type === "github_check" && task.github ? (
              <GithubSubmissionForm
                taskId={task.id}
                inputPlaceholder={task.github.inputPlaceholder}
                canSubmit={Boolean(session?.user?.id)}
              />
            ) : null}

            {task.type === "code" && task.code ? (
              <CodeSubmissionForm
                taskId={task.id}
                languages={task.code.languages}
                defaultLanguage={task.code.defaultLanguage}
                starterCode={task.code.starterCode}
                visibleCases={task.code.visibleCases}
                canSubmit={Boolean(session?.user?.id)}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
