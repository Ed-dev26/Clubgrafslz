-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "discountCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "discountReason" TEXT,
ADD COLUMN     "subtotalCents" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "order_events" (
    "id" BIGSERIAL NOT NULL,
    "orderId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userName" TEXT,
    "fromStatus" "OrderStatus",
    "toStatus" "OrderStatus" NOT NULL,
    "note" TEXT,

    CONSTRAINT "order_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_events_orderId_at_idx" ON "order_events"("orderId", "at");

-- AddForeignKey
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Pedidos antigos: subtotal = total (não tinham desconto) e um registro inicial no histórico.
UPDATE "orders" SET "subtotalCents" = "totalCents" WHERE "subtotalCents" = 0;
INSERT INTO "order_events" ("orderId", "at", "fromStatus", "toStatus", "note")
SELECT "id", "createdAt", NULL, 'ORCAMENTO', NULL FROM "orders";
INSERT INTO "order_events" ("orderId", "at", "fromStatus", "toStatus", "note")
SELECT "id", "updatedAt", NULL, "status", 'Etapa atual ao ligar o histórico.' FROM "orders" WHERE "status" <> 'ORCAMENTO';
