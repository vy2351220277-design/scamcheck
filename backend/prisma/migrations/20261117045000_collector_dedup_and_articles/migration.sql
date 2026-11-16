CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE "ai_collected_data"
  ADD COLUMN "dedupe_key" TEXT,
  ADD COLUMN "content_hash" TEXT,
  ADD COLUMN "last_seen_at" TIMESTAMP(3),
  ADD COLUMN "occurrence_count" INTEGER NOT NULL DEFAULT 1;

UPDATE "ai_collected_data"
SET
  "dedupe_key" = encode(digest(
    "type"::TEXT || ':' || CASE
      WHEN "type" = 'PHONE' THEN
        CASE
          WHEN LEFT(regexp_replace("value", '[^0-9]', '', 'g'), 2) = '84'
            AND LENGTH(regexp_replace("value", '[^0-9]', '', 'g')) = 11
          THEN '0' || SUBSTRING(regexp_replace("value", '[^0-9]', '', 'g') FROM 3)
          ELSE regexp_replace("value", '[^0-9]', '', 'g')
        END
      WHEN "type" = 'EMAIL' THEN LOWER(BTRIM("value"))
      ELSE regexp_replace("value", '[^0-9]', '', 'g')
    END,
    'sha256'
  ), 'hex'),
  "last_seen_at" = "collected_at";

WITH ranked AS (
  SELECT
    "id",
    "dedupe_key",
    FIRST_VALUE("id") OVER (
      PARTITION BY "dedupe_key"
      ORDER BY
        CASE "status" WHEN 'APPROVED' THEN 0 WHEN 'PENDING' THEN 1 ELSE 2 END,
        "collected_at" DESC,
        "id" DESC
    ) AS keeper_id
  FROM "ai_collected_data"
),
merged AS (
  SELECT
    "dedupe_key",
    STRING_AGG(DISTINCT "source", ', ' ORDER BY "source") AS sources,
    STRING_AGG(DISTINCT "source_url", ', ' ORDER BY "source_url")
      FILTER (WHERE "source_url" IS NOT NULL AND "source_url" <> '') AS source_urls,
    STRING_AGG(DISTINCT "content", E'\n\n---\n\n' ORDER BY "content") AS contents,
    MAX("collected_at") AS last_seen_at,
    SUM("occurrence_count") AS occurrence_count
  FROM "ai_collected_data"
  GROUP BY "dedupe_key"
)
UPDATE "ai_collected_data" AS keeper
SET
  "source" = merged.sources,
  "source_url" = merged.source_urls,
  "content" = LEFT(merged.contents, 10000),
  "last_seen_at" = merged.last_seen_at,
  "occurrence_count" = merged.occurrence_count
FROM ranked
JOIN merged USING ("dedupe_key")
WHERE keeper."id" = ranked.keeper_id;

WITH ranked AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "dedupe_key"
      ORDER BY
        CASE "status" WHEN 'APPROVED' THEN 0 WHEN 'PENDING' THEN 1 ELSE 2 END,
        "collected_at" DESC,
        "id" DESC
    ) AS duplicate_rank
  FROM "ai_collected_data"
)
DELETE FROM "ai_collected_data"
WHERE "id" IN (SELECT "id" FROM ranked WHERE duplicate_rank > 1);

UPDATE "ai_collected_data"
SET "content_hash" = encode(digest(
  LOWER(REGEXP_REPLACE(BTRIM("content"), '\s+', ' ', 'g')),
  'sha256'
), 'hex');

ALTER TABLE "ai_collected_data"
  ALTER COLUMN "dedupe_key" SET NOT NULL,
  ALTER COLUMN "last_seen_at" SET NOT NULL,
  ALTER COLUMN "last_seen_at" SET DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX "ai_collected_data_dedupe_key_key" ON "ai_collected_data"("dedupe_key");
CREATE INDEX "ai_collected_data_content_hash_idx" ON "ai_collected_data"("content_hash");

CREATE TABLE "ai_collected_articles" (
  "url_key" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_collected_articles_pkey" PRIMARY KEY ("url_key")
);

CREATE INDEX "ai_collected_articles_processed_at_idx" ON "ai_collected_articles"("processed_at");
