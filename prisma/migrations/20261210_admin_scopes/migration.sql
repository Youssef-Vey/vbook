-- AlterTable
ALTER TABLE "User" ADD COLUMN "adminScopes" TEXT[] NOT NULL DEFAULT '{}';
