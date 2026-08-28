-- ============================================================
-- PORTFOLIO JUAN ESTAY
-- MIGRATION 003 - LEADS
-- ============================================================

-- ============================================================
-- ENUM: LEAD STATUS
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'lead_status'
  ) THEN
    CREATE TYPE lead_status AS ENUM (
      'NEW',
      'CONTACTED',
      'MEETING',
      'QUOTATION',
      'WON',
      'LOST'
    );
  END IF;
END
$$;

-- ============================================================
-- TABLE: LEADS
-- ============================================================

CREATE TABLE IF NOT EXISTS leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Contact information
  name VARCHAR(150) NOT NULL,
  company VARCHAR(200),
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50),

  -- Commercial request
  service_type VARCHAR(120),
  budget_range VARCHAR(120),
  message TEXT NOT NULL,

  -- Internal management
  status lead_status NOT NULL DEFAULT 'NEW',
  notes TEXT,

  -- Tracking dates
  contacted_at TIMESTAMPTZ,
  meeting_at TIMESTAMPTZ,
  quotation_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,

  -- Audit
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_leads_status
ON leads(status);

CREATE INDEX IF NOT EXISTS idx_leads_created_at
ON leads(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_leads_email
ON leads(email);

CREATE INDEX IF NOT EXISTS idx_leads_company
ON leads(company);

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================

DROP TRIGGER IF EXISTS trg_leads_updated_at
ON leads;

CREATE TRIGGER trg_leads_updated_at
BEFORE UPDATE ON leads
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();