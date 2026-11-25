-- DropIndex
DROP INDEX "MatchEvent_matchId_sequenceNo_idx";

-- AlterTable
ALTER TABLE "Player" ADD COLUMN     "claimCodeExpiresAt" TIMESTAMP(3),
ADD COLUMN     "claimCodeHash" TEXT;

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "RateLimitBucket_expiresAt_idx" ON "RateLimitBucket"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "MatchEvent_matchId_sequenceNo_key" ON "MatchEvent"("matchId", "sequenceNo");

-- CreateIndex
CREATE INDEX "MatchLineup_playerId_idx" ON "MatchLineup"("playerId");
