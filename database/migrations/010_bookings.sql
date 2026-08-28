-- ============================================================
-- PORTFOLIO JUAN ESTAY
-- MIGRATION 010 - BOOKINGS
-- ============================================================

-- ============================================================
-- ENUM: BOOKING STATUS
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'booking_status'
  ) THEN
    CREATE TYPE booking_status AS ENUM (
      'PENDING',
      'CONFIRMED',
      'COMPLETED',
      'CANCELLED',
      'REJECTED',
      'NO_SHOW'
    );
  END IF;
END
$$;

-- ============================================================
-- TABLE: BOOKINGS
-- ============================================================

CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- ----------------------------------------------------------
  -- CONSULTING SERVICE
  -- ----------------------------------------------------------

  consulting_service_id UUID NOT NULL
  REFERENCES consulting_services(id)
  ON DELETE RESTRICT,

  -- ----------------------------------------------------------
  -- CLIENT
  -- ----------------------------------------------------------

  client_name VARCHAR(150) NOT NULL,

  client_email VARCHAR(255) NOT NULL,

  client_phone VARCHAR(50),

  company_name VARCHAR(200),

  -- ----------------------------------------------------------
  -- SCHEDULE
  -- ----------------------------------------------------------

  booking_date DATE NOT NULL,

  start_time TIME NOT NULL,

  end_time TIME NOT NULL,

  timezone VARCHAR(100)
  NOT NULL
  DEFAULT 'America/Santiago',

  duration_minutes INTEGER NOT NULL,

  -- ----------------------------------------------------------
  -- PRICE SNAPSHOT
  -- ----------------------------------------------------------

  hourly_rate_at_booking NUMERIC(12,2)
  NOT NULL,

  minimum_duration_minutes_at_booking INTEGER
  NOT NULL,

  billing_increment_minutes_at_booking INTEGER
  NOT NULL,

  currency VARCHAR(10)
  NOT NULL
  DEFAULT 'CLP',

  total_amount NUMERIC(12,2)
  NOT NULL,

  -- ----------------------------------------------------------
  -- BOOKING INFORMATION
  -- ----------------------------------------------------------

  status booking_status
  NOT NULL
  DEFAULT 'PENDING',

  client_message TEXT,

  admin_notes TEXT,

  -- ----------------------------------------------------------
  -- GOOGLE CALENDAR / GOOGLE MEET
  -- ----------------------------------------------------------

  google_calendar_event_id VARCHAR(255),

  google_meet_url TEXT,

  calendar_synced_at TIMESTAMPTZ,

  -- ----------------------------------------------------------
  -- STATUS DATES
  -- ----------------------------------------------------------

  confirmed_at TIMESTAMPTZ,

  cancelled_at TIMESTAMPTZ,

  completed_at TIMESTAMPTZ,

  rejected_at TIMESTAMPTZ,

  -- ----------------------------------------------------------
  -- AUDIT
  -- ----------------------------------------------------------

  created_at TIMESTAMPTZ
  NOT NULL
  DEFAULT NOW(),

  updated_at TIMESTAMPTZ
  NOT NULL
  DEFAULT NOW(),

  -- ==========================================================
  -- CHECKS
  -- ==========================================================

  CONSTRAINT chk_bookings_time_range
  CHECK (
    start_time < end_time
  ),

  CONSTRAINT chk_bookings_duration
  CHECK (
    duration_minutes >= 30
    AND duration_minutes <= 480
  ),

  CONSTRAINT chk_bookings_hourly_rate
  CHECK (
    hourly_rate_at_booking >= 0
  ),

  CONSTRAINT chk_bookings_total_amount
  CHECK (
    total_amount >= 0
  ),

  CONSTRAINT chk_bookings_minimum_duration
  CHECK (
    minimum_duration_minutes_at_booking >= 30
    AND minimum_duration_minutes_at_booking <= 480
  ),

  CONSTRAINT chk_bookings_billing_increment
  CHECK (
    billing_increment_minutes_at_booking IN (
      30,
      60
    )
  ),

  CONSTRAINT chk_bookings_duration_minimum
  CHECK (
    duration_minutes >=
    minimum_duration_minutes_at_booking
  ),

  CONSTRAINT chk_bookings_duration_increment
  CHECK (
    MOD(
      duration_minutes,
      billing_increment_minutes_at_booking
    ) = 0
  ),

  CONSTRAINT chk_bookings_duration_matches_time
  CHECK (
    duration_minutes =
    EXTRACT(
      EPOCH FROM (end_time - start_time)
    ) / 60
  )
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_bookings_service
ON bookings(consulting_service_id);

CREATE INDEX IF NOT EXISTS idx_bookings_date
ON bookings(booking_date);

CREATE INDEX IF NOT EXISTS idx_bookings_status
ON bookings(status);

CREATE INDEX IF NOT EXISTS idx_bookings_email
ON bookings(client_email);

CREATE INDEX IF NOT EXISTS idx_bookings_date_status
ON bookings(
  booking_date,
  status
);

CREATE INDEX IF NOT EXISTS idx_bookings_created_at
ON bookings(created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_google_event
ON bookings(google_calendar_event_id)
WHERE google_calendar_event_id IS NOT NULL;

-- ============================================================
-- PREVENT OVERLAPPING ACTIVE BOOKINGS
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'bookings_no_overlap'
  ) THEN

    ALTER TABLE bookings
    ADD CONSTRAINT bookings_no_overlap
    EXCLUDE USING gist (
      tsrange(
        booking_date + start_time,
        booking_date + end_time,
        '[)'
      ) WITH &&
    )
    WHERE (
      status IN (
        'PENDING'::booking_status,
        'CONFIRMED'::booking_status
      )
    );

  END IF;
END
$$;

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================

DROP TRIGGER IF EXISTS trg_bookings_updated_at
ON bookings;

CREATE TRIGGER trg_bookings_updated_at
BEFORE UPDATE ON bookings
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();