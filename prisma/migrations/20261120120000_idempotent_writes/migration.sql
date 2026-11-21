-- Nullable request IDs preserve existing fictional records while new API writes use them.
ALTER TABLE "Goal" ADD COLUMN "requestId" UUID;
ALTER TABLE "SourceDocument" ADD COLUMN "requestId" UUID, ADD COLUMN "contentHash" TEXT;
ALTER TABLE "Requirement" ADD COLUMN "requestId" UUID;
ALTER TABLE "PlanVersion" ADD COLUMN "requestId" UUID, ADD COLUMN "approvalRequestId" UUID;

CREATE UNIQUE INDEX "Goal_participantId_requestId_key" ON "Goal"("participantId", "requestId");
CREATE UNIQUE INDEX "SourceDocument_participantId_requestId_key" ON "SourceDocument"("participantId", "requestId");
CREATE UNIQUE INDEX "Requirement_participantId_requestId_key" ON "Requirement"("participantId", "requestId");
CREATE UNIQUE INDEX "PlanVersion_participantId_requestId_key" ON "PlanVersion"("participantId", "requestId");
CREATE UNIQUE INDEX "PlanVersion_participantId_approvalRequestId_key" ON "PlanVersion"("participantId", "approvalRequestId");
