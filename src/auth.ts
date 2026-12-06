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

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    userId?: string;
    mobileSessionId?: string;
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth(() => {
  const googleCreds = getGoogleCredentials();

  return {
    secret: getAuthSecret(),
    trustHost: true,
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
          if (profile?.email_verified !== true) {
            return "/organizer/login?error=AccessDenied";
          }
          const rawEmail = user.email ?? (profile?.email as string | undefined);
          const normalizedEmail = rawEmail?.trim().toLowerCase();
          if (!normalizedEmail) {
            return "/organizer/login?error=AccessDenied";
          }
          try {
            const googleId =
              account.providerAccountId || (profile?.sub as string | undefined) || null;

            let existingUser = googleId
              ? await db.user.findUnique({ where: { googleId } })
              : null;
            if (!existingUser) {
              existingUser = await db.user.findUnique({
                where: { email: normalizedEmail },
              });
            }

            if (existingUser) {
              await db.user.update({
                where: { id: existingUser.id },
                data: {
                  googleId: googleId ?? existingUser.googleId,
                  email: normalizedEmail,
                  name: user.name || existingUser.name || "ক্রিকেটার",
                  avatarUrl: user.image ?? existingUser.avatarUrl,
                },
              });
            } else {
              await db.user.create({
                data: {
                  email: normalizedEmail,
                  googleId,
                  name: user.name || "ক্রিকেটার",
                  avatarUrl: user.image ?? null,
                },
              });
            }
          } catch (error) {
            console.error("Failed to sync Google user with database:", error);
            return "/organizer/login?error=DatabaseSyncFailed";
          }
        }
        return true;
      },

      async jwt({ token, user }) {
        if (typeof token.mobileSessionId === "string") {
          const userId = (token.userId || token.id) as string | undefined;
          if (!userId) return {};
          const activeMobileSession = await db.mobileSession.findFirst({
            where: {
              id: token.mobileSessionId,
              userId,
              revokedAt: null,
              expiresAt: { gt: new Date() },
            },
            select: { id: true },
          });
          if (!activeMobileSession) return {};
        }

        // Cache token.userId / token.id: avoid DB hits on every request once hydrated
        if (!token.id || !token.userId || user) {
          const rawEmail = user?.email || (token.email as string | undefined);
          const email = rawEmail?.trim().toLowerCase();
          if (email) {
            try {
              const dbUser = await db.user.findUnique({
                where: { email },
                select: { id: true, name: true, email: true, avatarUrl: true },
              });
              if (dbUser) {
                token.id = dbUser.id;
                token.userId = dbUser.id;
                token.name = dbUser.name;
                token.email = dbUser.email;
                token.picture = dbUser.avatarUrl;
              } else if (!token.id && !token.userId) {
                throw new Error(`Authenticated user not found in database for ${email}`);
              }
            } catch (error) {
              console.error("Failed to attach db user id in jwt callback:", error);
              if (!token.id && !token.userId) {
                throw error;
              }
            }
          }
        }
        return token;
      },

      async session({ session, token }) {
        const userId = (token?.userId || token?.id) as string | undefined;
        if (userId) {
          session.user.id = userId;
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
