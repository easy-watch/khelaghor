import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { StaffAuthorizationError } from "@/lib/auth/staff";
import {
  createScorerPinLink,
  listScorerPinLinks,
  ScorerPinError,
} from "@/lib/auth/scorer-pin-service";
import { bn } from "@/lib/i18n/bn";
import { z } from "zod";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

const CreateScorerPinBodySchema = z.object({
  label: z.string().trim().min(1).max(60),
  customPin: z.string().trim().optional().nullable(),
  scopedMatchId: z.string().trim().optional().nullable(),
  expiresInHours: z.number().int().min(1).max(720).optional().nullable(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const { id: tournamentId } = await params;

  try {
    const links = await listScorerPinLinks({
      tournamentId,
      actorUserId: session.user.id,
    });
    return NextResponse.json({ links });
  } catch (error) {
    if (error instanceof StaffAuthorizationError || error instanceof ScorerPinError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/scorer-links/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(req, session.user.id);
  if (rateLimitResponse) return rateLimitResponse;

  const { id: tournamentId } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsed = CreateScorerPinBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || bn.common.error, code: "VALIDATION_ERROR" },
      { status: 400 }
    );
  }

  try {
    const result = await createScorerPinLink({
      tournamentId,
      actorUserId: session.user.id,
      label: parsed.data.label,
      customPin: parsed.data.customPin ?? null,
      scopedMatchId: parsed.data.scopedMatchId ?? null,
      expiresInHours: parsed.data.expiresInHours ?? null,
    });

    const scorerPath = result.staff.scopedMatchId
      ? `/scorer/${result.staff.scopedMatchId}?token=${encodeURIComponent(result.linkToken)}`
      : null;

    return NextResponse.json(
      {
        success: true,
        staff: result.staff,
        pin: result.pin,
        linkToken: result.linkToken,
        scorerPath,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof StaffAuthorizationError || error instanceof ScorerPinError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/scorer-links/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
