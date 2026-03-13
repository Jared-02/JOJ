import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { PrismaClient } from "@prisma/client";
import Link from "next/link";

const prisma = new PrismaClient();

export default async function ProfilePage() {
  const session = await getServerSession();

  if (!session?.user?.email) {
    redirect("/api/auth/signin");
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    include: {
      completions: { orderBy: { createdAt: "desc" } },
      submissions: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });

  if (!user) {
    return <div>User not found</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <Link href="/" className="text-blue-600 hover:underline">
            ← Back to Home
          </Link>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="bg-white p-6 rounded-lg shadow mb-6">
          <div className="flex items-center gap-4">
            {user.avatarUrl && (
              <img src={user.avatarUrl} alt={user.username} className="w-16 h-16 rounded-full" />
            )}
            <div>
              <h1 className="text-2xl font-bold">{user.username}</h1>
              <p className="text-gray-600">{user.email}</p>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow mb-6">
          <h2 className="text-xl font-semibold mb-4">Completed Tasks ({user.completions.length})</h2>
          {user.completions.length === 0 ? (
            <p className="text-gray-600">No completed tasks yet</p>
          ) : (
            <ul className="space-y-2">
              {user.completions.map((completion) => (
                <li key={completion.id} className="border-b pb-2">
                  <div className="flex justify-between">
                    <span className="font-medium">{completion.taskId}</span>
                    <span className="text-sm text-gray-600">
                      {new Date(completion.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <a href={completion.proofUrl} target="_blank" className="text-blue-600 text-sm hover:underline">
                    View Proof →
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Recent Submissions</h2>
          {user.submissions.length === 0 ? (
            <p className="text-gray-600">No submissions yet</p>
          ) : (
            <ul className="space-y-2">
              {user.submissions.map((sub) => (
                <li key={sub.id} className="border-b pb-2">
                  <div className="flex justify-between items-center">
                    <span className="font-medium">{sub.taskId}</span>
                    <span className={`px-2 py-1 rounded text-sm ${sub.status === "AC" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                      {sub.status}
                    </span>
                  </div>
                  <span className="text-sm text-gray-600">
                    {new Date(sub.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}
