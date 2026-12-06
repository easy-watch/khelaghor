import { NextRequest } from "next/server";
import { getPublicOngoingTournaments } from "@/lib/public/public-hub-service";
import { createCachedResponse } from "@/lib/http/etag";
import { reportApiError } from "@/lib/observability/api-error";

const MAX_PAGE_SIZE = 60;
const MAX_QUERY_LENGTH = 80;

export async function GET(request: NextRequest) {
  try {
    const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, MAX_QUERY_LENGTH) ?? "";
    const statusParam = request.nextUrl.searchParams.get("status");
    const status = statusParam === "COMPLETED" ? "COMPLETED" : "ONGOING";
    const parsedLimit = Number.parseInt(request.nextUrl.searchParams.get("limit") ?? "30", 10);
    const limit = Number.isFinite(parsedLimit)
      ? Math.max(1, Math.min(parsedLimit, MAX_PAGE_SIZE))
      : 30;

    const tournaments = await getPublicOngoingTournaments({ status, query, limit });
    return createCachedResponse({ tournaments }, request, {
      sMaxAge: 15,
      maxAge: 0,
      staleWhileRevalidate: 30,
    });
  } catch (error) {
    reportApiError(error, { route: "/api/public/tournaments" });
    return Response.json(
      { error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
