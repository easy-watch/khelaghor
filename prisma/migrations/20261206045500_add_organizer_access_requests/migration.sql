ALTER TABLE "User"
ADD COLUMN "accessRequestedAt" TIMESTAMP(3);

CREATE INDEX "User_accessRequestedAt_idx"
ON "User"("accessRequestedAt");
