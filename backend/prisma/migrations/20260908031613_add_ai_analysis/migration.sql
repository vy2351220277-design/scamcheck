-- AlterTable
ALTER TABLE "ai_collected_data" ADD COLUMN     "ai_analysis" JSONB;

-- AlterTable
ALTER TABLE "scam_entities" ADD COLUMN     "ai_analysis" JSONB;
