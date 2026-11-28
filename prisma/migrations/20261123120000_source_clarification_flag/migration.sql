ALTER TABLE "SourceDocument"
  ADD COLUMN "clarificationRequestedAt" TIMESTAMP(3),
  ADD COLUMN "clarificationNote" VARCHAR(500);
