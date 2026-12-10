-- AlterEnum
ALTER TYPE "JobStatus" ADD VALUE 'PREVIEW';

-- AlterTable
ALTER TABLE "IngestJob" ADD COLUMN     "actorId" TEXT,
ADD COLUMN     "changes" JSONB,
ADD COLUMN     "pendingText" TEXT,
ADD COLUMN     "rolledBackAt" TIMESTAMP(3);

