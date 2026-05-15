-- CreateEnum
CREATE TYPE "SchedulingMode" AS ENUM ('DATE_SPECIFIC', 'WEEKLY_TEMPLATE');

-- AlterTable
ALTER TABLE "Event" ADD COLUMN "schedulingMode" "SchedulingMode" NOT NULL DEFAULT 'DATE_SPECIFIC';
