import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { db } from "@/lib/db";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}
function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET or NEXTAUTH_SECRET must be configured in production");
    }
    return "khelaghor-dev-auth-secret-minimum-32-chars";
  }
  return secret;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  secret: getAuthSecret(),
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID || "mock-google-client-id",
      clientSecret: process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET || "mock-google-client-secret",
    }),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google" && user.email) {
        try {
          const googleId = account.providerAccountId || (profile?.sub as string);
          await db.user.upsert({
            where: { email: user.email },
            update: {
              googleId: googleId ?? undefined,
              name: user.name || "ক্রিকেটার",
              avatarUrl: user.image ?? undefined,
            },
            create: {
              email: user.email,
              googleId: googleId ?? null,
              name: user.name || "ক্রিকেটার",
              avatarUrl: user.image ?? null,
            },
          });
        } catch (error) {
          console.error("Failed to sync Google user with database:", error);
        }
      }
      return true;
    },

    async jwt({ token, user }) {
      if (user?.email || token?.email) {
        const email = user?.email || (token.email as string);
        try {
          const dbUser = await db.user.findUnique({
            where: { email },
            select: { id: true, name: true, email: true, avatarUrl: true },
          });
          if (dbUser) {
            token.id = dbUser.id;
            token.name = dbUser.name;
            token.email = dbUser.email;
            token.picture = dbUser.avatarUrl;
          }
        } catch (error) {
          console.error("Failed to attach db user id in jwt callback:", error);
        }
      }
      return token;
    },

    async session({ session, token }) {
      if (token?.id) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/organizer/login",
  },
});
