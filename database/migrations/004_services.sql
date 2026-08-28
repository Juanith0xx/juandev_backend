-- ============================================================
-- PORTFOLIO JUAN ESTAY
-- MIGRATION 004 - SERVICES
-- ============================================================

-- ============================================================
-- TABLE: SERVICES
-- ============================================================

CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  name VARCHAR(150) NOT NULL,

  slug VARCHAR(180) NOT NULL UNIQUE,

  short_description TEXT,

  description TEXT,

  icon VARCHAR(120),

  starting_price NUMERIC(12,2),

  currency VARCHAR(10) NOT NULL DEFAULT 'CLP',

  is_featured BOOLEAN NOT NULL DEFAULT FALSE,

  is_active BOOLEAN NOT NULL DEFAULT TRUE,

  display_order INTEGER NOT NULL DEFAULT 0,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_services_starting_price
    CHECK (
      starting_price IS NULL
      OR starting_price >= 0
    )
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_services_active
ON services(is_active);

CREATE INDEX IF NOT EXISTS idx_services_featured
ON services(is_featured);

CREATE INDEX IF NOT EXISTS idx_services_display_order
ON services(display_order);

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================

DROP TRIGGER IF EXISTS trg_services_updated_at
ON services;

CREATE TRIGGER trg_services_updated_at
BEFORE UPDATE ON services
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();