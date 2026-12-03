-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "phoneTailHash" TEXT;

-- CreateIndex
CREATE INDEX "customers_phoneTailHash_idx" ON "customers"("phoneTailHash");
