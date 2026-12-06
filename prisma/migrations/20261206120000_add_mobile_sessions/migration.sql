CREATE TABLE "MobileAuthNonce" (
    "id" TEXT NOT NULL,
    "nonceHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MobileAuthNonce_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MobileAuthNonce_nonceHash_key" ON "MobileAuthNonce"("nonceHash");
CREATE INDEX "MobileAuthNonce_expiresAt_idx" ON "MobileAuthNonce"("expiresAt");


CREATE TABLE "MobileSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MobileSession_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MobileSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "MobileSession_refreshTokenHash_key" ON "MobileSession"("refreshTokenHash");
CREATE INDEX "MobileSession_userId_familyId_revokedAt_expiresAt_idx" ON "MobileSession"("userId", "familyId", "revokedAt", "expiresAt");
CREATE INDEX "MobileSession_familyId_revokedAt_expiresAt_idx" ON "MobileSession"("familyId", "revokedAt", "expiresAt");
CREATE INDEX "MobileSession_expiresAt_idx" ON "MobileSession"("expiresAt");
