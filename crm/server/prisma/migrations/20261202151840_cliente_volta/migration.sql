-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "origin" TEXT;

-- CreateTable
CREATE TABLE "repurchase_marks" (
    "customerId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "until" TIMESTAMP(3),
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userName" TEXT,

    CONSTRAINT "repurchase_marks_pkey" PRIMARY KEY ("customerId","productId")
);

-- AddForeignKey
ALTER TABLE "repurchase_marks" ADD CONSTRAINT "repurchase_marks_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repurchase_marks" ADD CONSTRAINT "repurchase_marks_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Regras no próprio banco: origem só da lista; lembrete só com as duas ações conhecidas.
ALTER TABLE "customers" ADD CONSTRAINT "customers_origin_ok" CHECK ("origin" IS NULL OR "origin" IN ('Instagram', 'Indicação de cliente', 'Passou na frente da loja', 'Google', 'WhatsApp', 'App ClubGraf', 'Cardápio web', 'Outro'));
ALTER TABLE "repurchase_marks" ADD CONSTRAINT "repurchase_marks_action_ok" CHECK (("action" = 'OFERECI' AND "until" IS NOT NULL) OR ("action" = 'NAO' AND "until" IS NULL));
CREATE INDEX "customers_origin_idx" ON "customers" ("origin");
