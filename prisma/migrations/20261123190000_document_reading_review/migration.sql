CREATE TYPE "ReadingReviewStatus" AS ENUM ('LEGACY', 'FAMILIAR_CLEAR', 'HUMAN_REVIEW_PENDING', 'HUMAN_REVIEWED', 'HUMAN_REVIEW_REJECTED');

ALTER TABLE "SourceDocument"
  ADD COLUMN "readingReviewStatus" "ReadingReviewStatus" NOT NULL DEFAULT 'LEGACY',
  ADD COLUMN "readingRouteReason" VARCHAR(300),
  ADD COLUMN "readingReferenceId" VARCHAR(100),
  ADD COLUMN "reviewedText" TEXT,
  ADD COLUMN "readingReviewedAt" TIMESTAMP(3),
  ADD COLUMN "readingReviewerId" VARCHAR(200),
  ADD COLUMN "readingReviewReason" VARCHAR(500);
