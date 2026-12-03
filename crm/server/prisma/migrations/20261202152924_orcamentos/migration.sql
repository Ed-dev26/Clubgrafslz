-- CreateTable
CREATE TABLE "quote_settings" (
    "orderId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "quote_settings_pkey" PRIMARY KEY ("orderId")
);

-- CreateTable
CREATE TABLE "quote_versions" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "byName" TEXT NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "contentKey" TEXT NOT NULL,
    "validDays" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quote_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_sends" (
    "id" BIGSERIAL NOT NULL,
    "versionId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userName" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3),

    CONSTRAINT "quote_sends_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quote_versions_token_key" ON "quote_versions"("token");

-- CreateIndex
CREATE UNIQUE INDEX "quote_versions_orderId_version_key" ON "quote_versions"("orderId", "version");

-- CreateIndex
CREATE INDEX "quote_sends_versionId_idx" ON "quote_sends"("versionId");

-- CreateIndex
CREATE INDEX "quote_sends_status_idx" ON "quote_sends"("status");

-- CreateIndex
CREATE INDEX "receipt_sends_status_idx" ON "receipt_sends"("status");

-- AddForeignKey
ALTER TABLE "quote_settings" ADD CONSTRAINT "quote_settings_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_versions" ADD CONSTRAINT "quote_versions_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_sends" ADD CONSTRAINT "quote_sends_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "quote_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Regras no próprio banco.
ALTER TABLE "quote_versions" ADD CONSTRAINT "quote_versions_ok" CHECK ("version" >= 1 AND "totalCents" >= 0 AND "validDays" IN (7, 15, 30));
ALTER TABLE "quote_sends" ADD CONSTRAINT "quote_sends_channel_ok" CHECK ("channel" IN ('whatsapp', 'email'));
ALTER TABLE "quote_sends" ADD CONSTRAINT "quote_sends_status_ok" CHECK ("status" IN ('ENVIADO', 'NA_FILA'));
