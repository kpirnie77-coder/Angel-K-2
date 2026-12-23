-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "logoCheckedAt" TIMESTAMP(3),
ADD COLUMN "logoCheckNote" TEXT;

-- CreateTable
CREATE TABLE "StoredImage" (
    "key" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "contentType" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoredImage_pkey" PRIMARY KEY ("key")
);
