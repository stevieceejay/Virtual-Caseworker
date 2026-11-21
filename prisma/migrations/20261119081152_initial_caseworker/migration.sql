-- CreateEnum
CREATE TYPE "RecordState" AS ENUM ('ACTIVE', 'TRASH', 'PURGED');

-- CreateEnum
CREATE TYPE "RequirementStatus" AS ENUM ('NEEDS_CLARIFICATION', 'AWAITING_PARTICIPANT_REVIEW', 'PARTICIPANT_CONFIRMED', 'EXTERNALLY_VERIFIED', 'SOURCE_REMOVED', 'CORRECTED');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'APPROVED', 'NEEDS_REVIEW');

-- CreateEnum
CREATE TYPE "ProfileEntryKind" AS ENUM ('INTEREST', 'SELF_REPORTED_SKILL', 'SELF_REPORTED_PROGRESS');

-- CreateTable
CREATE TABLE "Participant" (
    "id" UUID NOT NULL,
    "clerkUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Participant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Goal" (
    "id" UUID NOT NULL,
    "participantId" UUID NOT NULL,
    "title" TEXT,
    "isPriority" BOOLEAN NOT NULL DEFAULT false,
    "state" "RecordState" NOT NULL DEFAULT 'ACTIVE',
    "deletedAt" TIMESTAMP(3),
    "purgeAfter" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Goal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceDocument" (
    "id" UUID NOT NULL,
    "participantId" UUID NOT NULL,
    "filename" TEXT,
    "mimeType" TEXT,
    "blobPath" TEXT,
    "state" "RecordState" NOT NULL DEFAULT 'ACTIVE',
    "deletedAt" TIMESTAMP(3),
    "purgeAfter" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SourceDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Requirement" (
    "id" UUID NOT NULL,
    "participantId" UUID NOT NULL,
    "sourceDocumentId" UUID NOT NULL,
    "statement" TEXT,
    "status" "RequirementStatus" NOT NULL DEFAULT 'AWAITING_PARTICIPANT_REVIEW',
    "replacesRequirementId" UUID,
    "participantReviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Requirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanVersion" (
    "id" UUID NOT NULL,
    "participantId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT',
    "content" JSONB NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanGoal" (
    "planVersionId" UUID NOT NULL,
    "goalId" UUID NOT NULL,

    CONSTRAINT "PlanGoal_pkey" PRIMARY KEY ("planVersionId","goalId")
);

-- CreateTable
CREATE TABLE "PlanRequirement" (
    "planVersionId" UUID NOT NULL,
    "requirementId" UUID NOT NULL,

    CONSTRAINT "PlanRequirement_pkey" PRIMARY KEY ("planVersionId","requirementId")
);

-- CreateTable
CREATE TABLE "IntakeAnswer" (
    "id" UUID NOT NULL,
    "participantId" UUID NOT NULL,
    "questionKey" TEXT NOT NULL,
    "answer" JSONB,
    "skipCount" INTEGER NOT NULL DEFAULT 0,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntakeAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfileEntry" (
    "id" UUID NOT NULL,
    "participantId" UUID NOT NULL,
    "goalId" UUID,
    "kind" "ProfileEntryKind" NOT NULL,
    "wording" TEXT,
    "value" DECIMAL(12,2),
    "unit" TEXT,
    "activityDate" TIMESTAMP(3),
    "state" "RecordState" NOT NULL DEFAULT 'ACTIVE',
    "deletedAt" TIMESTAMP(3),
    "purgeAfter" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfileEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChangeEvent" (
    "id" UUID NOT NULL,
    "participantId" UUID NOT NULL,
    "entityKind" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChangeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Participant_clerkUserId_key" ON "Participant"("clerkUserId");

-- CreateIndex
CREATE INDEX "Goal_participantId_state_idx" ON "Goal"("participantId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "SourceDocument_blobPath_key" ON "SourceDocument"("blobPath");

-- CreateIndex
CREATE INDEX "SourceDocument_participantId_state_idx" ON "SourceDocument"("participantId", "state");

-- CreateIndex
CREATE INDEX "Requirement_participantId_status_idx" ON "Requirement"("participantId", "status");

-- CreateIndex
CREATE INDEX "Requirement_sourceDocumentId_idx" ON "Requirement"("sourceDocumentId");

-- CreateIndex
CREATE INDEX "PlanVersion_participantId_status_idx" ON "PlanVersion"("participantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PlanVersion_participantId_version_key" ON "PlanVersion"("participantId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "IntakeAnswer_participantId_questionKey_key" ON "IntakeAnswer"("participantId", "questionKey");

-- CreateIndex
CREATE INDEX "ProfileEntry_participantId_state_idx" ON "ProfileEntry"("participantId", "state");

-- CreateIndex
CREATE INDEX "ChangeEvent_expiresAt_idx" ON "ChangeEvent"("expiresAt");

-- CreateIndex
CREATE INDEX "ChangeEvent_participantId_entityId_idx" ON "ChangeEvent"("participantId", "entityId");

-- AddForeignKey
ALTER TABLE "Goal" ADD CONSTRAINT "Goal_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceDocument" ADD CONSTRAINT "SourceDocument_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_sourceDocumentId_fkey" FOREIGN KEY ("sourceDocumentId") REFERENCES "SourceDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_replacesRequirementId_fkey" FOREIGN KEY ("replacesRequirementId") REFERENCES "Requirement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanVersion" ADD CONSTRAINT "PlanVersion_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanGoal" ADD CONSTRAINT "PlanGoal_planVersionId_fkey" FOREIGN KEY ("planVersionId") REFERENCES "PlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanGoal" ADD CONSTRAINT "PlanGoal_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanRequirement" ADD CONSTRAINT "PlanRequirement_planVersionId_fkey" FOREIGN KEY ("planVersionId") REFERENCES "PlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanRequirement" ADD CONSTRAINT "PlanRequirement_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntakeAnswer" ADD CONSTRAINT "IntakeAnswer_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfileEntry" ADD CONSTRAINT "ProfileEntry_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfileEntry" ADD CONSTRAINT "ProfileEntry_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChangeEvent" ADD CONSTRAINT "ChangeEvent_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
