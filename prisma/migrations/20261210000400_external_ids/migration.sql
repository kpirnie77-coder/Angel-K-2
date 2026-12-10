-- AlterTable
ALTER TABLE "ExternalProfile" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'link-only',
ADD COLUMN     "matchedAt" TIMESTAMP(3),
ADD COLUMN     "sourceId" TEXT;

