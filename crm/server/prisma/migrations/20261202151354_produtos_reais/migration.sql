-- AlterTable
ALTER TABLE "products" ADD COLUMN     "description" TEXT,
ADD COLUMN     "unit" TEXT NOT NULL DEFAULT 'UN',
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "priceCents" DROP NOT NULL,
ALTER COLUMN "costCents" DROP NOT NULL,
ALTER COLUMN "costCents" DROP DEFAULT;

-- CreateTable
CREATE TABLE "product_price_changes" (
    "id" BIGSERIAL NOT NULL,
    "productId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userName" TEXT NOT NULL,
    "fromCents" INTEGER,
    "toCents" INTEGER,

    CONSTRAINT "product_price_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_price_changes_productId_idx" ON "product_price_changes"("productId");

-- AddForeignKey
ALTER TABLE "product_price_changes" ADD CONSTRAINT "product_price_changes_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Regras também no banco: preço e custo, quando preenchidos, são válidos; nome não repete (sem diferenciar maiúsculas).
ALTER TABLE "products" ADD CONSTRAINT "products_price_ok" CHECK ("priceCents" IS NULL OR ("priceCents" > 0 AND "priceCents" <= 10000000));
ALTER TABLE "products" ADD CONSTRAINT "products_cost_ok" CHECK ("costCents" IS NULL OR ("costCents" >= 0 AND "costCents" <= 10000000));
ALTER TABLE "products" ADD CONSTRAINT "products_lead_ok" CHECK ("leadDays" >= 0 AND "leadDays" <= 60);
CREATE UNIQUE INDEX "products_name_lower_key" ON "products" (lower("name"));
