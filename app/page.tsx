import { getServerSession } from "next-auth";
import Link from "next/link";

export default async function Home() {
  const session = await getServerSession();

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold">Geek OJ</h1>
          <div>
            {session ? (
              <div className="flex gap-4 items-center">
                <Link href="/profile" className="text-blue-600 hover:underline">
                  Profile
                </Link>
                <a href="/api/auth/signout" className="text-red-600 hover:underline">
                  Sign Out
                </a>
              </div>
            ) : (
              <a href="/api/auth/signin" className="bg-blue-600 text-white px-4 py-2 rounded">
                Sign In with GitHub
              </a>
            )}
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <h2 className="text-3xl font-bold mb-6">Tasks</h2>
        <div className="grid gap-4">
          <Link
            href="/tasks/github-verified-commit-01"
            className="bg-white p-6 rounded-lg shadow hover:shadow-lg transition"
          >
            <h3 className="text-xl font-semibold mb-2">
              完成一次 Verified GitHub Commit
            </h3>
            <p className="text-gray-600">
              在你的 GitHub Public Repo 完成一次带有 Verified 绿色签名标签的 commit
            </p>
          </Link>
        </div>
      </main>
    </div>
  );
}
