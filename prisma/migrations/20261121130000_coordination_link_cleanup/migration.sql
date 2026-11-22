ALTER TABLE "GoalRequirement" DROP CONSTRAINT "GoalRequirement_goalId_fkey";
ALTER TABLE "GoalRequirement" DROP CONSTRAINT "GoalRequirement_requirementId_fkey";
ALTER TABLE "GoalRequirement" ADD CONSTRAINT "GoalRequirement_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GoalRequirement" ADD CONSTRAINT "GoalRequirement_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProfileEntryGoal" DROP CONSTRAINT "ProfileEntryGoal_profileEntryId_fkey";
ALTER TABLE "ProfileEntryGoal" DROP CONSTRAINT "ProfileEntryGoal_goalId_fkey";
ALTER TABLE "ProfileEntryGoal" ADD CONSTRAINT "ProfileEntryGoal_profileEntryId_fkey" FOREIGN KEY ("profileEntryId") REFERENCES "ProfileEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfileEntryGoal" ADD CONSTRAINT "ProfileEntryGoal_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
