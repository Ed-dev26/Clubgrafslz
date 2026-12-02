-- CreateTable
CREATE TABLE "cloud_purges" (
    "key" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "done" TIMESTAMP(3),

    CONSTRAINT "cloud_purges_pkey" PRIMARY KEY ("key")
);
