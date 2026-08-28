-- ============================================================
-- PORTFOLIO
-- MIGRATION 012 - BOOKINGS NO SHOW TIMESTAMP
-- ============================================================

ALTER TABLE bookings
ADD COLUMN IF NOT EXISTS no_show_at TIMESTAMPTZ;

-- Backfill existing NO_SHOW bookings using the last known update time.
UPDATE bookings
SET no_show_at = COALESCE(updated_at, NOW())
WHERE status = 'NO_SHOW'::booking_status
  AND no_show_at IS NULL;
