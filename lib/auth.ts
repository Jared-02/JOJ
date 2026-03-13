import { prisma } from "@/lib/prisma";
import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import GithubProvider, { type GithubProfile } from "next-auth/providers/github";

export const authOptions: NextAuthOptions = {
  providers: [
    GithubProvider({
      clientId: process.env.GITHUB_CLIENT_ID ?? "",
      clientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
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

      const dbUser = await prisma.user.upsert({
        where: { githubId: githubProfile.id.toString() },
        update: {
          username: githubProfile.login,
          email: githubProfile.email,
          avatarUrl: githubProfile.avatar_url,
        },
        create: {
          githubId: githubProfile.id.toString(),
          username: githubProfile.login,
          email: githubProfile.email,
          avatarUrl: githubProfile.avatar_url,
        },
      });

      user.id = dbUser.id;
      user.name = dbUser.username;
      user.email = dbUser.email;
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
          token.email = dbUser.email;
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
        session.user.email =
          typeof token.email === "string" ? token.email : session.user.email;
        session.user.image =
          typeof token.picture === "string" ? token.picture : session.user.image;
      }

      return session;
    },
  },
};

export function getAuthSession() {
  return getServerSession(authOptions);
}
