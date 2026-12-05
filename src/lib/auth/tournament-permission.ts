import { db } from "@/lib/db";
import { isFounderEmail } from "@/lib/auth/founder";

export interface TournamentCreationSession {
  user?: { id?: string; email?: string | null };
}

/** Founders bypass the database flag; all other users require explicit approval. */
export async function canCreateTournament(
  session: TournamentCreationSession | null
): Promise<boolean> {
  const userId = session?.user?.id;
  if (!userId) return false;
  if (isFounderEmail(session.user?.email)) return true;

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { canCreateTournament: true },
  });
  return user?.canCreateTournament === true;
}
