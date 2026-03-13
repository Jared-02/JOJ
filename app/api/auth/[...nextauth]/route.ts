import NextAuth from "next-auth";
import GithubProvider from "next-auth/providers/github";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const handler = NextAuth({
  providers: [
    GithubProvider({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
    }),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "github" && profile) {
        await prisma.user.upsert({
          where: { githubId: profile.id.toString() },
          update: {
            username: profile.login as string,
            email: profile.email as string,
            avatarUrl: profile.avatar_url as string,
          },
          create: {
            githubId: profile.id.toString(),
            username: profile.login as string,
            email: profile.email as string,
            avatarUrl: profile.avatar_url as string,
          },
        });
      }
      return true;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        const dbUser = await prisma.user.findUnique({
          where: { githubId: token.sub },
        });
        if (dbUser) {
          session.user.id = dbUser.id;
        }
      }
      return session;
    },
  },
});

export { handler as GET, handler as POST };
