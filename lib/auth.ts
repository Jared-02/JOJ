import { prisma } from "@/lib/prisma";
import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import GithubProvider, { type GithubProfile } from "next-auth/providers/github";

type GithubUserRecordInput = {
  githubId: string;
  username: string;
  avatarUrl?: string | null;
};

async function syncGithubUserRecord({ githubId, username, avatarUrl }: GithubUserRecordInput) {
  const existingUser = await prisma.user.findUnique({
    where: { githubId },
  });

  if (!existingUser) {
    return prisma.user.create({
      data: {
        githubId,
        username,
        avatarUrl: avatarUrl ?? null,
      },
    });
  }

  if (existingUser.username !== username || existingUser.avatarUrl !== (avatarUrl ?? null)) {
    return prisma.user.update({
      where: { githubId },
      data: {
        username,
        avatarUrl: avatarUrl ?? null,
      },
    });
  }

  return existingUser;
}

export const authOptions: NextAuthOptions = {
  providers: [
    GithubProvider({
      clientId: process.env.GITHUB_CLIENT_ID ?? "",
      clientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
      authorization: {
        params: {
          scope: "read:user",
        },
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider !== "github" || !profile) {
        return false;
      }

      const githubProfile = profile as GithubProfile;

      if (!githubProfile.login || !githubProfile.id) {
        return false;
      }

      const dbUser = await syncGithubUserRecord({
        githubId: githubProfile.id.toString(),
        username: githubProfile.login,
        avatarUrl: githubProfile.avatar_url,
      });

      user.id = dbUser.id;
      user.name = dbUser.username;
      user.image = dbUser.avatarUrl;

      return true;
    },
    async jwt({ token, user, account, profile }) {
      if (account?.provider === "github" && profile) {
        const githubProfile = profile as GithubProfile;
        const dbUser = await prisma.user.findUnique({
          where: { githubId: githubProfile.id.toString() },
        });

        if (dbUser) {
          token.userId = dbUser.id;
          token.githubId = dbUser.githubId;
          token.username = dbUser.username;
          token.picture = dbUser.avatarUrl;
        }
      }

      if (user?.id && !token.userId) {
        token.userId = user.id;
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = typeof token.userId === "string" ? token.userId : "";
        session.user.githubId =
          typeof token.githubId === "string" ? token.githubId : "";
        session.user.username =
          typeof token.username === "string"
            ? token.username
            : session.user.name ?? "github-user";
        session.user.name = session.user.username;
        session.user.image =
          typeof token.picture === "string" ? token.picture : session.user.image;
      }

      return session;
    },
  },
};

export function getAuthSession() {
  return getServerSession(authOptions).then(async (session) => {
    if (!session?.user?.githubId || !session.user.username) {
      return session;
    }

    const dbUser = await syncGithubUserRecord({
      githubId: session.user.githubId,
      username: session.user.username,
      avatarUrl: session.user.image,
    });

    session.user.id = dbUser.id;
    session.user.githubId = dbUser.githubId;
    session.user.username = dbUser.username;
    session.user.name = dbUser.username;
    session.user.image = dbUser.avatarUrl;

    return session;
  });
}
