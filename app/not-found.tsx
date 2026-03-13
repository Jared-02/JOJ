import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl items-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="w-full rounded-[36px] border border-white/70 bg-white/80 p-8 text-center shadow-[0_24px_80px_rgba(15,23,42,0.08)] backdrop-blur">
        <p className="text-xs font-semibold uppercase tracking-[0.32em] text-slate-500">404</p>
        <h1 className="mt-4 text-4xl font-semibold text-slate-950">Task not found</h1>
        <p className="mt-3 text-base text-slate-600">这个任务不存在，或者还没有被发布。</p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center rounded-full bg-slate-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-cyan-700"
        >
          Return to task board
        </Link>
      </div>
    </div>
  );
}
