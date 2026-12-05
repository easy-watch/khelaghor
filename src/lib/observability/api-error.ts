import { randomUUID } from "node:crypto";
import * as Sentry from "@sentry/nextjs";

export interface ApiErrorContext {
  route: string;
  userId?: string | null;
  requestId?: string | null;
}

/** Report unexpected API failures with enough context to correlate server logs. */
export function reportApiError(error: unknown, context: ApiErrorContext): void {
  const requestId = context.requestId || randomUUID();
  const errorName = error instanceof Error ? error.name : "UnknownError";
  const message = error instanceof Error ? error.message : String(error);
  const metadata = {
    level: "error",
    route: context.route,
    userId: context.userId ?? null,
    requestId,
    errorName,
    message,
  };

  console.error(JSON.stringify(metadata));
  Sentry.withScope((scope) => {
    scope.setTag("api.route", context.route);
    scope.setTag("request.id", requestId);
    if (context.userId) scope.setUser({ id: context.userId });
    scope.setContext("api", metadata);
    Sentry.captureException(error);
  });
}
