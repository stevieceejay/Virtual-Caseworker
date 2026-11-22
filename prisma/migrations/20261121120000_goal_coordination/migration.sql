CREATE TABLE "GoalRequirement" (
    "goalId" UUID NOT NULL,
    "requirementId" UUID NOT NULL,
    CONSTRAINT "GoalRequirement_pkey" PRIMARY KEY ("goalId", "requirementId")
);

ALTER TABLE "ProfileEntry" ADD COLUMN "requestId" UUID;
CREATE UNIQUE INDEX "ProfileEntry_participantId_requestId_key" ON "ProfileEntry"("participantId", "requestId");

CREATE INDEX "GoalRequirement_requirementId_idx" ON "GoalRequirement"("requirementId");
ALTER TABLE "GoalRequirement" ADD CONSTRAINT "GoalRequirement_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GoalRequirement" ADD CONSTRAINT "GoalRequirement_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ProfileEntryGoal" (
    "profileEntryId" UUID NOT NULL,
    "goalId" UUID NOT NULL,
    CONSTRAINT "ProfileEntryGoal_pkey" PRIMARY KEY ("profileEntryId", "goalId")
);

CREATE INDEX "ProfileEntryGoal_goalId_idx" ON "ProfileEntryGoal"("goalId");
ALTER TABLE "ProfileEntryGoal" ADD CONSTRAINT "ProfileEntryGoal_profileEntryId_fkey" FOREIGN KEY ("profileEntryId") REFERENCES "ProfileEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProfileEntryGoal" ADD CONSTRAINT "ProfileEntryGoal_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
