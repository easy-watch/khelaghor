import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { reportApiError } from "@/lib/observability/api-error";

export async function GET() {
  const startTime = Date.now();
  try {
    // Verify database connectivity and presence of the distributed rate-limit table.
    await db.$queryRaw`SELECT 1`;
    const tableCheck = await db.$queryRaw<Array<{ tableName: string | null }>>`
      SELECT to_regclass('public."RateLimitBucket"')::text AS "tableName"
    `;
    if (!tableCheck[0]?.tableName) {
      throw new Error('Required table "RateLimitBucket" is missing');
    }
    const latencyMs = Date.now() - startTime;

    return NextResponse.json(
      {
        status: "ok",
        app: "khelaghor",
        timestamp: new Date().toISOString(),
        database: "connected",
        latencyMs,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    reportApiError(error, { route: "/api/health" });
    const latencyMs = Date.now() - startTime;
    const isProd = process.env.NODE_ENV === "production";
    return NextResponse.json(
      {
        status: "error",
        app: "khelaghor",
        timestamp: new Date().toISOString(),
        database: "disconnected",
        latencyMs,
        error: isProd
          ? "Service unavailable"
          : error instanceof Error
          ? error.message
          : "Unknown error",
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }
}
