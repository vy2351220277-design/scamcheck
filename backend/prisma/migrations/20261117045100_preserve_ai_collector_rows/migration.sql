BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE "ai_collected_data"
  ADD COLUMN IF NOT EXISTS "dedupe_key" TEXT,
  ADD COLUMN IF NOT EXISTS "content_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "ai_analysis" JSONB,
  ADD COLUMN IF NOT EXISTS "last_seen_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "occurrence_count" INTEGER NOT NULL DEFAULT 1;

DROP INDEX IF EXISTS "ai_collected_data_dedupe_key_key";

WITH normalized AS (
  SELECT
    "id",
    "status"::TEXT AS "status",
    "collected_at",
    "dedupe_key",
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
    END AS "normalized_entity"
  FROM "ai_collected_data"
),
candidate_keys AS (
  SELECT
    "id",
    "status",
    "collected_at",
    COALESCE(
      NULLIF(BTRIM("dedupe_key"), ''),
      encode(digest("normalized_entity", 'sha256'), 'hex')
    ) AS "candidate_key"
  FROM normalized
),
ranked AS (
  SELECT
    "id",
    "candidate_key",
    ROW_NUMBER() OVER (
      PARTITION BY "candidate_key"
      ORDER BY
        CASE "status" WHEN 'APPROVED' THEN 0 WHEN 'PENDING' THEN 1 ELSE 2 END,
        "collected_at" DESC,
        "id" DESC
    ) AS "duplicate_rank"
  FROM candidate_keys
)
UPDATE "ai_collected_data" AS item
SET "dedupe_key" = CASE
  WHEN ranked."duplicate_rank" = 1 THEN ranked."candidate_key"
  ELSE ranked."candidate_key" || ':legacy:' || item."id"::TEXT
END
FROM ranked
WHERE item."id" = ranked."id";

DO $$
DECLARE
  conflict_id INTEGER;
  replacement_key TEXT;
BEGIN
  LOOP
    SELECT duplicate."id"
    INTO conflict_id
    FROM (
      SELECT
        "id",
        ROW_NUMBER() OVER (PARTITION BY "dedupe_key" ORDER BY "id") AS "duplicate_rank"
      FROM "ai_collected_data"
    ) AS duplicate
    WHERE duplicate."duplicate_rank" > 1
    ORDER BY duplicate."id"
    LIMIT 1;

    EXIT WHEN conflict_id IS NULL;

    LOOP
      replacement_key := 'legacy:' || conflict_id::TEXT || ':' ||
        md5(random()::TEXT || clock_timestamp()::TEXT || conflict_id::TEXT);
      EXIT WHEN NOT EXISTS (
        SELECT 1
        FROM "ai_collected_data"
        WHERE "dedupe_key" = replacement_key
      );
    END LOOP;

    UPDATE "ai_collected_data"
    SET "dedupe_key" = replacement_key
    WHERE "id" = conflict_id;
  END LOOP;
END $$;

UPDATE "ai_collected_data"
SET "content_hash" = encode(digest(
  LOWER(REGEXP_REPLACE(BTRIM("content"), '\s+', ' ', 'g')),
  'sha256'
), 'hex')
WHERE "content_hash" IS NULL;

UPDATE "ai_collected_data"
SET "last_seen_at" = "collected_at"
WHERE "last_seen_at" IS NULL;

UPDATE "ai_collected_data"
SET "occurrence_count" = 1
WHERE "occurrence_count" IS NULL;

ALTER TABLE "ai_collected_data"
  ALTER COLUMN "dedupe_key" SET NOT NULL,
  ALTER COLUMN "last_seen_at" SET NOT NULL,
  ALTER COLUMN "last_seen_at" SET DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN "occurrence_count" SET NOT NULL,
  ALTER COLUMN "occurrence_count" SET DEFAULT 1;

CREATE UNIQUE INDEX IF NOT EXISTS "ai_collected_data_dedupe_key_key"
  ON "ai_collected_data"("dedupe_key");
CREATE INDEX IF NOT EXISTS "ai_collected_data_content_hash_idx"
  ON "ai_collected_data"("content_hash");

CREATE TABLE IF NOT EXISTS "ai_collected_articles" (
  "url_key" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_collected_articles_pkey" PRIMARY KEY ("url_key")
);

CREATE INDEX IF NOT EXISTS "ai_collected_articles_processed_at_idx"
  ON "ai_collected_articles"("processed_at");

COMMIT;
