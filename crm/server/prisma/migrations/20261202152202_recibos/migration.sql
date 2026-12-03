-- DropIndex
DROP INDEX "customers_origin_idx";

-- CreateTable
CREATE TABLE "receipts" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "orderId" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issuedByName" TEXT NOT NULL,
    "paymentsKey" TEXT NOT NULL,
    "paidCents" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "replacesNumber" INTEGER,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receipt_sends" (
    "id" BIGSERIAL NOT NULL,
    "receiptId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userName" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3),

    CONSTRAINT "receipt_sends_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "receipts_number_key" ON "receipts"("number");

-- CreateIndex
CREATE UNIQUE INDEX "receipts_token_key" ON "receipts"("token");

-- CreateIndex
CREATE INDEX "receipts_orderId_idx" ON "receipts"("orderId");

-- CreateIndex
CREATE INDEX "receipt_sends_receiptId_idx" ON "receipt_sends"("receiptId");

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_sends" ADD CONSTRAINT "receipt_sends_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "receipts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Regras no próprio banco.
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_paid_ok" CHECK ("paidCents" > 0);
ALTER TABLE "receipt_sends" ADD CONSTRAINT "receipt_sends_channel_ok" CHECK ("channel" IN ('whatsapp', 'email'));
ALTER TABLE "receipt_sends" ADD CONSTRAINT "receipt_sends_status_ok" CHECK ("status" IN ('ENVIADO', 'NA_FILA'));
