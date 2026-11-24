-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MatchEventKind" ADD VALUE 'MATCH_START';
ALTER TYPE "MatchEventKind" ADD VALUE 'INNINGS_START';
ALTER TYPE "MatchEventKind" ADD VALUE 'INNINGS_END';

-- DropForeignKey
ALTER TABLE "MatchEvent" DROP CONSTRAINT "MatchEvent_inningsId_fkey";

-- AlterTable
ALTER TABLE "MatchEvent" ADD COLUMN     "inningsNo" INTEGER,
ADD COLUMN     "matchId" TEXT,
ADD COLUMN     "payloadJson" JSONB,
ALTER COLUMN "inningsId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "MatchEvent_matchId_sequenceNo_idx" ON "MatchEvent"("matchId", "sequenceNo");

-- AddForeignKey
ALTER TABLE "MatchEvent" ADD CONSTRAINT "MatchEvent_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchEvent" ADD CONSTRAINT "MatchEvent_inningsId_fkey" FOREIGN KEY ("inningsId") REFERENCES "InningsSummary"("id") ON DELETE SET NULL ON UPDATE CASCADE;
