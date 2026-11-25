/**
 * Lazy environment helpers for Auth.js configuration.
 * Separated from src/auth.ts so build-time imports never fail and unit tests
 * can verify secret/credential rules without importing next-auth internals.
 */

export function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "AUTH_SECRET or NEXTAUTH_SECRET must be configured in production"
      );
    }
    return "khelaghor-dev-auth-secret-minimum-32-chars";
  }
  return secret;
}

export function getGoogleCredentials(): {
  clientId: string;
  clientSecret: string;
} {
  const clientId =
    process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID;
  const clientSecret =
    process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "AUTH_GOOGLE_ID/GOOGLE_CLIENT_ID and AUTH_GOOGLE_SECRET/GOOGLE_CLIENT_SECRET must be configured in production"
      );
    }
    return {
      clientId: clientId || "dev-google-client-id",
      clientSecret: clientSecret || "dev-google-client-secret",
    };
  }

  return { clientId, clientSecret };
}
