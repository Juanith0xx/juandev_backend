-- ============================================================
-- PORTFOLIO JUAN ESTAY
-- MIGRATION 008 - AVAILABILITY EXCEPTIONS
-- ============================================================

-- ============================================================
-- ENUM: EXCEPTION TYPE
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'availability_exception_type'
  ) THEN
    CREATE TYPE availability_exception_type AS ENUM (
      'BLOCKED',
      'AVAILABLE'
    );
  END IF;
END
$$;

-- ============================================================
-- TABLE: AVAILABILITY EXCEPTIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS availability_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  exception_date DATE NOT NULL,

  exception_type availability_exception_type
  NOT NULL,

  start_time TIME,

  end_time TIME,

  timezone VARCHAR(100)
  NOT NULL
  DEFAULT 'America/Santiago',

  slot_interval_minutes INTEGER
  NOT NULL
  DEFAULT 30,

  reason VARCHAR(255),

  is_active BOOLEAN
  NOT NULL
  DEFAULT TRUE,

  created_at TIMESTAMPTZ
  NOT NULL
  DEFAULT NOW(),

  updated_at TIMESTAMPTZ
  NOT NULL
  DEFAULT NOW(),

  -- AVAILABLE always requires a time range.
  -- BLOCKED can be full day or partial.
  CONSTRAINT chk_availability_exception_times
  CHECK (
    (
      exception_type = 'BLOCKED'
      AND (
        (
          start_time IS NULL
          AND end_time IS NULL
        )
        OR
        (
          start_time IS NOT NULL
          AND end_time IS NOT NULL
          AND start_time < end_time
        )
      )
    )
    OR
    (
      exception_type = 'AVAILABLE'
      AND start_time IS NOT NULL
      AND end_time IS NOT NULL
      AND start_time < end_time
    )
  ),

  CONSTRAINT chk_availability_exception_slot
  CHECK (
    slot_interval_minutes IN (
      15,
      30,
      60
    )
  )
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_availability_exceptions_date
ON availability_exceptions(exception_date);

CREATE INDEX IF NOT EXISTS idx_availability_exceptions_type
ON availability_exceptions(exception_type);

CREATE INDEX IF NOT EXISTS idx_availability_exceptions_active
ON availability_exceptions(is_active);

CREATE INDEX IF NOT EXISTS idx_availability_exceptions_date_active
ON availability_exceptions(
  exception_date,
  is_active
);

-- ============================================================
-- PREVENT EXACT DUPLICATES
-- ============================================================

CREATE UNIQUE INDEX IF NOT EXISTS idx_availability_exceptions_unique
ON availability_exceptions(
  exception_date,
  exception_type,
  COALESCE(start_time, '00:00:00'::time),
  COALESCE(end_time, '00:00:00'::time),
  timezone
);

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================

DROP TRIGGER IF EXISTS trg_availability_exceptions_updated_at
ON availability_exceptions;

CREATE TRIGGER trg_availability_exceptions_updated_at
BEFORE UPDATE ON availability_exceptions
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();