-- CreateTable
CREATE TABLE "sales_follow_ups" (
    "id" BIGSERIAL NOT NULL,
    "orderId" TEXT NOT NULL,
    "step" INTEGER NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userName" TEXT NOT NULL,

    CONSTRAINT "sales_follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales_leads" (
    "orderId" TEXT NOT NULL,
    "talkingAt" TIMESTAMP(3),
    "talkingBy" TEXT,
    "lostReason" TEXT,
    "lostNote" TEXT,
    "lostAt" TIMESTAMP(3),
    "lostBy" TEXT,

    CONSTRAINT "sales_leads_pkey" PRIMARY KEY ("orderId")
);

-- CreateIndex
CREATE UNIQUE INDEX "sales_follow_ups_orderId_step_key" ON "sales_follow_ups"("orderId", "step");

-- AddForeignKey
ALTER TABLE "sales_follow_ups" ADD CONSTRAINT "sales_follow_ups_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_leads" ADD CONSTRAINT "sales_leads_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
