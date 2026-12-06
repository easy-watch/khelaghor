import { NextRequest, NextResponse } from "next/server";
import { authenticateMobileAccessToken } from "@/lib/auth/mobile-session";
import { db } from "@/lib/db";
import { reportApiError } from "@/lib/observability/api-error";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const userId = token ? await authenticateMobileAccessToken(token) : null;
  if (!userId) return NextResponse.json({ error: "Sign-in required", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });
  try {
    const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, avatarUrl: true } });
    if (!user) return NextResponse.json({ error: "Account not found", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });
    const tournaments = await db.tournament.findMany({
      where: { deletedAt: null, staff: { some: { userId, role: "OWNER", isActive: true } } },
      select: {
        id: true, slug: true, name: true, format: true, status: true, district: true, upazila: true, venue: true, startDate: true,
        _count: { select: { teams: { where: { deletedAt: null, approvalStatus: "APPROVED" } }, matches: { where: { deletedAt: null } } } },
        matches: { where: { deletedAt: null, status: "LIVE", isBye: false }, select: { id: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({
      user,
      tournaments: tournaments.map((tournament) => ({
        id: tournament.id, slug: tournament.slug, name: tournament.name, format: tournament.format, status: tournament.status,
        district: tournament.district, upazila: tournament.upazila, groundName: tournament.venue,
        startDate: tournament.startDate?.toISOString() ?? null,
        teamCount: tournament._count.teams, matchCount: tournament._count.matches, liveMatchCount: tournament.matches.length,
      })),
    }, { headers: noStore });
  } catch (error) {
    reportApiError(error, { route: "/api/mobile/me", userId });
    return NextResponse.json({ error: "Account information unavailable", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}
