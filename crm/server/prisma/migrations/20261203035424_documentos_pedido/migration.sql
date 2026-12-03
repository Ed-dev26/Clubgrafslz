-- CreateTable
CREATE TABLE "order_sheets" (
    "orderId" TEXT NOT NULL,
    "specs" TEXT[],
    "notes" TEXT,
    "savedByName" TEXT NOT NULL,
    "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_sheets_pkey" PRIMARY KEY ("orderId")
);

-- CreateTable
CREATE TABLE "order_deliveries" (
    "orderId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receiverName" TEXT,
    "receiverDoc" TEXT,
    "isCustomer" BOOLEAN NOT NULL,
    "registeredByName" TEXT NOT NULL,

    CONSTRAINT "order_deliveries_pkey" PRIMARY KEY ("orderId")
);

-- CreateTable
CREATE TABLE "order_confirmations" (
    "id" BIGSERIAL NOT NULL,
    "orderId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userName" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "channel" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3),

    CONSTRAINT "order_confirmations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "order_confirmations_token_key" ON "order_confirmations"("token");

-- CreateIndex
CREATE INDEX "order_confirmations_orderId_idx" ON "order_confirmations"("orderId");

-- CreateIndex
CREATE INDEX "order_confirmations_status_idx" ON "order_confirmations"("status");

-- AddForeignKey
ALTER TABLE "order_sheets" ADD CONSTRAINT "order_sheets_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_deliveries" ADD CONSTRAINT "order_deliveries_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_confirmations" ADD CONSTRAINT "order_confirmations_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
