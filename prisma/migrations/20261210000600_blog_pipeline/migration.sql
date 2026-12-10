-- AlterEnum
ALTER TYPE "TopicStatus" ADD VALUE 'SUGGESTED';

-- AlterTable
ALTER TABLE "BlogPost" ADD COLUMN     "checks" JSONB,
ADD COLUMN     "decidedById" TEXT,
ADD COLUMN     "generation" JSONB,
ADD COLUMN     "indexNowAt" TIMESTAMP(3),
ADD COLUMN     "newsletterAt" TIMESTAMP(3),
ADD COLUMN     "rejectedReason" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewerIsAttorney" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reviewerTitle" TEXT,
ADD COLUMN     "topicId" TEXT,
ADD COLUMN     "verifiedCitations" TEXT[];

-- AlterTable
ALTER TABLE "BlogTopic" ADD COLUMN     "sourceName" TEXT,
ADD COLUMN     "sourceUrl" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "BlogTopic_sourceUrl_key" ON "BlogTopic"("sourceUrl");

-- AddForeignKey
ALTER TABLE "BlogPost" ADD CONSTRAINT "BlogPost_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "BlogTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

