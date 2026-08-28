-- ============================================================
-- PORTAFOLIO JUAN ESTAY
-- MIGRATION 002 - TESTIMONIALS
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'testimonial_status'
  ) THEN
    CREATE TYPE testimonial_status AS ENUM (
      'PENDING',
      'APPROVED',
      'REJECTED',
      'HIDDEN'
    );
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS testimonials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  client_name VARCHAR(150) NOT NULL,

  company_name VARCHAR(200),

  position VARCHAR(200),

  project_name VARCHAR(200),

  review TEXT NOT NULL,

  rating SMALLINT NOT NULL,

  linkedin_url TEXT,

  website_url TEXT,

  avatar_url TEXT,

  status testimonial_status NOT NULL DEFAULT 'PENDING',

  consent_to_publish BOOLEAN NOT NULL DEFAULT FALSE,

  is_featured BOOLEAN NOT NULL DEFAULT FALSE,

  approved_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_testimonials_rating
    CHECK (
      rating >= 1
      AND rating <= 5
    )
);

CREATE INDEX IF NOT EXISTS idx_testimonials_status
ON testimonials(status);

CREATE INDEX IF NOT EXISTS idx_testimonials_featured
ON testimonials(is_featured);

CREATE INDEX IF NOT EXISTS idx_testimonials_created_at
ON testimonials(created_at DESC);

DROP TRIGGER IF EXISTS trg_testimonials_updated_at
ON testimonials;

CREATE TRIGGER trg_testimonials_updated_at
BEFORE UPDATE ON testimonials
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();