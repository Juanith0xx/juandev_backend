-- ============================================================
-- PORTFOLIO JUAN ESTAY
-- MIGRATION 006 - CONSULTING HOURLY RATES
-- ============================================================

-- ============================================================
-- RENAME COLUMNS SAFELY
-- ============================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'consulting_services'
      AND column_name = 'price'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'consulting_services'
      AND column_name = 'hourly_rate'
  ) THEN
    ALTER TABLE consulting_services
    RENAME COLUMN price TO hourly_rate;
  END IF;
END
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'consulting_services'
      AND column_name = 'duration_minutes'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'consulting_services'
      AND column_name = 'minimum_duration_minutes'
  ) THEN
    ALTER TABLE consulting_services
    RENAME COLUMN duration_minutes TO minimum_duration_minutes;
  END IF;
END
$$;

-- ============================================================
-- BILLING INCREMENT
-- ============================================================

ALTER TABLE consulting_services
ADD COLUMN IF NOT EXISTS billing_increment_minutes INTEGER
NOT NULL DEFAULT 60;

-- ============================================================
-- UPDATE CONSTRAINTS
-- ============================================================

ALTER TABLE consulting_services
DROP CONSTRAINT IF EXISTS chk_consulting_duration;

ALTER TABLE consulting_services
DROP CONSTRAINT IF EXISTS chk_consulting_price;

ALTER TABLE consulting_services
DROP CONSTRAINT IF EXISTS chk_consulting_minimum_duration;

ALTER TABLE consulting_services
DROP CONSTRAINT IF EXISTS chk_consulting_hourly_rate;

ALTER TABLE consulting_services
DROP CONSTRAINT IF EXISTS chk_consulting_billing_increment;

ALTER TABLE consulting_services
ADD CONSTRAINT chk_consulting_minimum_duration
CHECK (
  minimum_duration_minutes >= 30
  AND minimum_duration_minutes <= 480
);

ALTER TABLE consulting_services
ADD CONSTRAINT chk_consulting_hourly_rate
CHECK (
  hourly_rate >= 0
);

ALTER TABLE consulting_services
ADD CONSTRAINT chk_consulting_billing_increment
CHECK (
  billing_increment_minutes IN (30, 60)
);
