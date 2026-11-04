-- CreateTable
CREATE TABLE "RemarkRead" (
    "userId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RemarkRead_pkey" PRIMARY KEY ("userId","studentId")
);
