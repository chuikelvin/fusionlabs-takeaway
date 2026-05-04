-- CreateTable
CREATE TABLE "UserOfferEligibility" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "offerType" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserOfferEligibility_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserOfferEligibility_userId_idx" ON "UserOfferEligibility"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserOfferEligibility_userId_offerId_offerType_key" ON "UserOfferEligibility"("userId", "offerId", "offerType");

