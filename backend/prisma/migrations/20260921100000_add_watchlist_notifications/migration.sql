-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM (
    'SYSTEM',
    'REPORT_APPROVED',
    'EVIDENCE_ADDED',
    'AI_ANALYSIS_UPDATED',
    'SOURCE_ADDED',
    'ENTITY_VERIFIED',
    'RISK_SCORE_CHANGED'
);

-- AlterTable: existing rows remain valid as SYSTEM notifications without an entity.
ALTER TABLE "notifications"
ADD COLUMN "entity_id" INTEGER,
ADD COLUMN "type" "NotificationType" NOT NULL DEFAULT 'SYSTEM';

-- CreateTable
CREATE TABLE "watchlists" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "entity_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watchlists_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at");
CREATE INDEX "notifications_user_id_entity_id_type_created_at_idx" ON "notifications"("user_id", "entity_id", "type", "created_at");
CREATE INDEX "notifications_entity_id_idx" ON "notifications"("entity_id");
CREATE INDEX "watchlists_user_id_idx" ON "watchlists"("user_id");
CREATE INDEX "watchlists_entity_id_idx" ON "watchlists"("entity_id");
CREATE UNIQUE INDEX "watchlists_user_id_entity_id_key" ON "watchlists"("user_id", "entity_id");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_entity_id_fkey" FOREIGN KEY ("entity_id") REFERENCES "scam_entities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "watchlists" ADD CONSTRAINT "watchlists_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "watchlists" ADD CONSTRAINT "watchlists_entity_id_fkey" FOREIGN KEY ("entity_id") REFERENCES "scam_entities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
