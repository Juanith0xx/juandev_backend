-- ============================================================
-- PORTFOLIO JUAN ESTAY
-- MIGRATION 011 - GOOGLE CALENDAR CONNECTIONS
-- ============================================================

-- ============================================================
-- TABLE: GOOGLE CALENDAR CONNECTIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS google_calendar_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  user_id UUID NOT NULL
  REFERENCES users(id)
  ON DELETE CASCADE,

  google_email VARCHAR(255),

  calendar_id VARCHAR(255)
  NOT NULL
  DEFAULT 'primary',

  refresh_token_encrypted TEXT NOT NULL,

  scope TEXT,

  is_active BOOLEAN
  NOT NULL
  DEFAULT TRUE,

  connected_at TIMESTAMPTZ
  NOT NULL
  DEFAULT NOW(),

  last_sync_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ
  NOT NULL
  DEFAULT NOW(),

  updated_at TIMESTAMPTZ
  NOT NULL
  DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_google_calendar_connections_user
ON google_calendar_connections(user_id);

CREATE INDEX IF NOT EXISTS idx_google_calendar_connections_active
ON google_calendar_connections(is_active);

CREATE UNIQUE INDEX IF NOT EXISTS idx_google_calendar_connections_user_calendar
ON google_calendar_connections(
  user_id,
  calendar_id
);

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================

DROP TRIGGER IF EXISTS trg_google_calendar_connections_updated_at
ON google_calendar_connections;

CREATE TRIGGER trg_google_calendar_connections_updated_at
BEFORE UPDATE ON google_calendar_connections
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();