-- ============================================================
-- PORTFOLIO JUAN ESTAY
-- MIGRATION 007 - AVAILABILITY RULES
-- ============================================================

-- ============================================================
-- TABLE: AVAILABILITY RULES
-- ============================================================

CREATE TABLE IF NOT EXISTS availability_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- ISO weekday:
  -- 1 = Monday
  -- 2 = Tuesday
  -- 3 = Wednesday
  -- 4 = Thursday
  -- 5 = Friday
  -- 6 = Saturday
  -- 7 = Sunday
  day_of_week SMALLINT NOT NULL,

  start_time TIME NOT NULL,

  end_time TIME NOT NULL,

  timezone VARCHAR(100)
  NOT NULL
  DEFAULT 'America/Santiago',

  -- Determines how often a possible start time is generated.
  -- Example: 30 allows 18:00, 18:30, 19:00, etc.
  slot_interval_minutes INTEGER
  NOT NULL
  DEFAULT 30,

  -- Optional validity period.
  effective_from DATE,

  effective_to DATE,

  is_active BOOLEAN
  NOT NULL
  DEFAULT TRUE,

  created_at TIMESTAMPTZ
  NOT NULL
  DEFAULT NOW(),

  updated_at TIMESTAMPTZ
  NOT NULL
  DEFAULT NOW(),

  CONSTRAINT chk_availability_day_of_week
    CHECK (
      day_of_week >= 1
      AND day_of_week <= 7
    ),

  CONSTRAINT chk_availability_time_range
    CHECK (
      start_time < end_time
    ),

  CONSTRAINT chk_availability_slot_interval
    CHECK (
      slot_interval_minutes IN (
        15,
        30,
        60
      )
    ),

  CONSTRAINT chk_availability_effective_dates
    CHECK (
      effective_to IS NULL
      OR effective_from IS NULL
      OR effective_to >= effective_from
    )
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_availability_rules_day
ON availability_rules(day_of_week);

CREATE INDEX IF NOT EXISTS idx_availability_rules_active
ON availability_rules(is_active);

CREATE INDEX IF NOT EXISTS idx_availability_rules_effective_dates
ON availability_rules(
  effective_from,
  effective_to
);

-- ============================================================
-- PREVENT EXACT DUPLICATES
-- ============================================================

CREATE UNIQUE INDEX IF NOT EXISTS idx_availability_rules_unique
ON availability_rules(
  day_of_week,
  start_time,
  end_time,
  timezone
);

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================

DROP TRIGGER IF EXISTS trg_availability_rules_updated_at
ON availability_rules;

CREATE TRIGGER trg_availability_rules_updated_at
BEFORE UPDATE ON availability_rules
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();