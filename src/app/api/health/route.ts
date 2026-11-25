import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  const startTime = Date.now();
  try {
    // Verify database connectivity
    await db.$queryRaw`SELECT 1`;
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
    console.error("[HEALTH_CHECK_ERROR]", error);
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
