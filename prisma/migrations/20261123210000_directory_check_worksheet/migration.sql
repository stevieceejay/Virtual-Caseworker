CREATE TYPE "DirectoryCheckResult" AS ENUM ('MATCH', 'MISMATCH', 'NOT_PUBLICLY_CHECKABLE');

ALTER TABLE "SourceDocument"
  ADD COLUMN "directoryCheckResult" "DirectoryCheckResult",
  ADD COLUMN "directoryId" VARCHAR(60),
  ADD COLUMN "directoryClaimedIssuer" VARCHAR(160),
  ADD COLUMN "directoryClaimedOfficial" VARCHAR(160),
  ADD COLUMN "directoryDocumentDate" TIMESTAMP(3),
  ADD COLUMN "directoryCheckNote" VARCHAR(500),
  ADD COLUMN "directoryCheckedAt" TIMESTAMP(3),
  ADD COLUMN "directoryReviewerId" VARCHAR(200);
