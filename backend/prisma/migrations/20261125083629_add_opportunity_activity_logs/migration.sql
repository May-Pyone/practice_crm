-- AlterEnum
ALTER TYPE "ActivityType" ADD VALUE 'DOCUMENT';

-- CreateTable
CREATE TABLE "OpportunityLog" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "metadata" JSONB,
    "opportunityId" TEXT NOT NULL,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpportunityLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OpportunityLog_opportunityId_createdAt_idx" ON "OpportunityLog"("opportunityId", "createdAt");

-- AddForeignKey
ALTER TABLE "OpportunityLog" ADD CONSTRAINT "OpportunityLog_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "Opportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpportunityLog" ADD CONSTRAINT "OpportunityLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
