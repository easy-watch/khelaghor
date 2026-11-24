-- AlterTable
ALTER TABLE "TournamentStaff" ADD COLUMN     "pinExpiresAt" TIMESTAMP(3),
ADD COLUMN     "pinTokenHash" TEXT,
ADD COLUMN     "scopedMatchId" TEXT;

-- CreateIndex
CREATE INDEX "TournamentStaff_scopedMatchId_idx" ON "TournamentStaff"("scopedMatchId");
