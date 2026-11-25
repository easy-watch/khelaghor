import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { db } from "@/lib/db";
import { getAuthSecret, getGoogleCredentials } from "@/lib/auth/auth-env";

export { getAuthSecret, getGoogleCredentials };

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

export const { handlers, signIn, signOut, auth } = NextAuth(() => {
  const googleCreds = getGoogleCredentials();

  return {
    secret: getAuthSecret(),
    session: { strategy: "jwt" },
    providers: [
      Google({
        clientId: googleCreds.clientId,
        clientSecret: googleCreds.clientSecret,
      }),
    ],
    callbacks: {
      async signIn({ user, account, profile }) {
        if (account?.provider === "google") {
          if (!user.email) {
            return "/organizer/login?error=AccessDenied";
          }
          try {
            const googleId =
              account.providerAccountId || (profile?.sub as string);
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
            return "/organizer/login?error=DatabaseSyncFailed";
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
      error: "/organizer/login",
    },
  };
});
