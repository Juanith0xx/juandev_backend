-- ============================================================
-- PORTFOLIO JUAN ESTAY
-- MIGRATION 009 - AVAILABILITY EXCEPTION RECURRENCE
-- ============================================================

ALTER TABLE availability_exceptions
ADD COLUMN IF NOT EXISTS repeats_yearly BOOLEAN
NOT NULL
DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_availability_exceptions_repeats_yearly
ON availability_exceptions(repeats_yearly);