import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkFounderAuthority, isFounderEmail } from "@/lib/auth/founder";
import { db } from "@/lib/db";
import { bn } from "@/lib/i18n/bn";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

function forbiddenResponse(status: number, message: string, code?: string) {
  return NextResponse.json(
    { error: message, code },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET() {
  const session = await auth();
  const authority = checkFounderAuthority(session);
  if (!authority.authorized) {
    return forbiddenResponse(authority.status, authority.message || bn.founder.forbiddenDesc, authority.code);
  }

  try {
    const [users, requests, candidates] = await Promise.all([
      db.user.findMany({
        where: { canCreateTournament: true },
        select: { id: true, email: true, name: true, canCreateTournament: true },
        orderBy: { email: "asc" },
      }),
      db.user.findMany({
        where: {
          canCreateTournament: false,
          accessRequestedAt: { not: null },
          email: { not: null },
        },
        select: {
          id: true,
          email: true,
          name: true,
          canCreateTournament: true,
          accessRequestedAt: true,
        },
        orderBy: { accessRequestedAt: "asc" },
      }),
      db.user.findMany({
        where: {
          canCreateTournament: false,
          accessRequestedAt: null,
          email: { not: null },
        },
        select: {
          id: true,
          email: true,
          name: true,
          canCreateTournament: true,
          accessRequestedAt: true,
        },
        orderBy: { email: "asc" },
        take: 100,
      }),
    ]);
    const safeRequests = requests.filter(
      (user) => !user.email || !isFounderEmail(user.email)
    );
    const safeCandidates = candidates.filter(
      (user) => !user.email || !isFounderEmail(user.email)
    );
    return NextResponse.json(
      { users, requests: safeRequests, candidates: safeCandidates },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    reportApiError(error, { route: "/api/founder/organizers/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  const authority = checkFounderAuthority(session);
  if (!authority.authorized) {
    return forbiddenResponse(authority.status, authority.message || bn.founder.forbiddenDesc, authority.code);
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(request, session?.user?.id);
  if (rateLimitResponse) return rateLimitResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body", code: "INVALID_JSON" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body", code: "INVALID_BODY" }, { status: 400 });
  }

  const { email, canCreateTournament: permission } = body as Record<string, unknown>;
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return NextResponse.json({ error: bn.founder.invalidOrganizerEmail, code: "INVALID_EMAIL" }, { status: 400 });
  }
  if (typeof permission !== "boolean") {
    return NextResponse.json({ error: "Permission must be a boolean", code: "INVALID_PERMISSION" }, { status: 400 });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await db.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true, name: true },
  });
  if (!user) {
    return NextResponse.json({ error: bn.founder.organizerNotFound, code: "USER_NOT_FOUND" }, { status: 404 });
  }
  if (user.email && isFounderEmail(user.email)) {
    return NextResponse.json({ error: "Founder permissions cannot be changed here", code: "FOUNDER_IMMUTABLE" }, { status: 400 });
  }

  try {
    const updated = await db.user.update({
      where: { id: user.id },
      data: { canCreateTournament: permission, accessRequestedAt: null },
      select: {
        id: true,
        email: true,
        name: true,
        canCreateTournament: true,
        accessRequestedAt: true,
      },
    });
    return NextResponse.json({ user: updated }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    reportApiError(error, { route: "/api/founder/organizers/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
