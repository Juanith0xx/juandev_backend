-- ============================================================
-- PORTFOLIO JUAN ESTAY
-- MIGRATION 005 - CONSULTING SERVICES
-- ============================================================

-- ============================================================
-- ENUM: CONSULTING MODE
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'consulting_mode'
  ) THEN
    CREATE TYPE consulting_mode AS ENUM (
      'ONLINE',
      'IN_PERSON',
      'HYBRID'
    );
  END IF;
END
$$;

-- ============================================================
-- TABLE: CONSULTING SERVICES
-- ============================================================

CREATE TABLE IF NOT EXISTS consulting_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  name VARCHAR(150) NOT NULL,

  slug VARCHAR(180) NOT NULL UNIQUE,

  short_description TEXT,

  description TEXT,

  duration_minutes INTEGER NOT NULL,

  price NUMERIC(12,2) NOT NULL,

  currency VARCHAR(10) NOT NULL DEFAULT 'CLP',

  mode consulting_mode NOT NULL DEFAULT 'ONLINE',

  location_text VARCHAR(255),

  icon VARCHAR(120),

  is_featured BOOLEAN NOT NULL DEFAULT FALSE,

  is_active BOOLEAN NOT NULL DEFAULT TRUE,

  display_order INTEGER NOT NULL DEFAULT 0,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_consulting_duration
    CHECK (
      duration_minutes >= 15
      AND duration_minutes <= 480
    ),

  CONSTRAINT chk_consulting_price
    CHECK (
      price >= 0
    )
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_consulting_services_active
ON consulting_services(is_active);

CREATE INDEX IF NOT EXISTS idx_consulting_services_featured
ON consulting_services(is_featured);

CREATE INDEX IF NOT EXISTS idx_consulting_services_display_order
ON consulting_services(display_order);

CREATE INDEX IF NOT EXISTS idx_consulting_services_mode
ON consulting_services(mode);

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================

DROP TRIGGER IF EXISTS trg_consulting_services_updated_at
ON consulting_services;

CREATE TRIGGER trg_consulting_services_updated_at
BEFORE UPDATE ON consulting_services
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();