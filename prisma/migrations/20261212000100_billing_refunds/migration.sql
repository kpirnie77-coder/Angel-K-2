-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "lastPastDueAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "BillingRefund" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "unavailableHours" DOUBLE PRECISION,
    "fraction" DOUBLE PRECISION NOT NULL,
    "amountCents" INTEGER,
    "status" TEXT NOT NULL,
    "stripeRefundId" TEXT,
    "error" TEXT,
    "decidedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingRefund_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BillingRefund_status_idx" ON "BillingRefund"("status");

-- CreateIndex
CREATE UNIQUE INDEX "BillingRefund_subscriptionId_kind_periodStart_key" ON "BillingRefund"("subscriptionId", "kind", "periodStart");

-- AddForeignKey
ALTER TABLE "BillingRefund" ADD CONSTRAINT "BillingRefund_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

