-- Add needsRefresh column to CustomerType
ALTER TABLE "CustomerType" ADD COLUMN "needsRefresh" BOOLEAN NOT NULL DEFAULT true;

-- Add index on needsRefresh for faster lookups
CREATE INDEX "CustomerType_needsRefresh_idx" ON "CustomerType"("needsRefresh");
