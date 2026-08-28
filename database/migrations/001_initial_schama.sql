-- ============================================================
-- PORTAFOLIO JUAN ESTAY
-- MIGRATION 001 - INITIAL SCHEMA
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- FUNCIÓN UPDATED_AT
-- ============================================================

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- ENUMS
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'user_role'
  ) THEN
    CREATE TYPE user_role AS ENUM (
      'ADMIN'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typname = 'project_type'
  ) THEN
    CREATE TYPE project_type AS ENUM (
      'PERSONAL',
      'PROFESSIONAL',
      'FREELANCE',
      'CONFIDENTIAL'
    );
  END IF;
END
$$;

-- ============================================================
-- USERS
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,

  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,

  role user_role NOT NULL DEFAULT 'ADMIN',

  is_active BOOLEAN NOT NULL DEFAULT TRUE,

  last_login_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email
ON users(email);

CREATE INDEX IF NOT EXISTS idx_users_active
ON users(is_active);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- PROJECTS
-- ============================================================

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  title VARCHAR(200) NOT NULL,

  slug VARCHAR(220) NOT NULL UNIQUE,

  short_description TEXT,
  description TEXT,

  project_type project_type NOT NULL DEFAULT 'PERSONAL',

  client_name VARCHAR(200),

  is_confidential BOOLEAN NOT NULL DEFAULT FALSE,
  client_visible BOOLEAN NOT NULL DEFAULT TRUE,

  cover_image_url TEXT,

  demo_url TEXT,
  github_url TEXT,

  start_date DATE,
  end_date DATE,

  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,

  display_order INTEGER NOT NULL DEFAULT 0,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_slug
ON projects(slug);

CREATE INDEX IF NOT EXISTS idx_projects_published
ON projects(is_published);

CREATE INDEX IF NOT EXISTS idx_projects_featured
ON projects(is_featured);

CREATE INDEX IF NOT EXISTS idx_projects_display_order
ON projects(display_order);

DROP TRIGGER IF EXISTS trg_projects_updated_at ON projects;

CREATE TRIGGER trg_projects_updated_at
BEFORE UPDATE ON projects
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- PROJECT IMAGES
-- ============================================================

CREATE TABLE IF NOT EXISTS project_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  project_id UUID NOT NULL,

  image_url TEXT NOT NULL,

  alt_text VARCHAR(255),

  is_cover BOOLEAN NOT NULL DEFAULT FALSE,

  display_order INTEGER NOT NULL DEFAULT 0,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_project_images_project
    FOREIGN KEY (project_id)
    REFERENCES projects(id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_images_project_id
ON project_images(project_id);

-- ============================================================
-- TECHNOLOGIES
-- ============================================================

CREATE TABLE IF NOT EXISTS technologies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  name VARCHAR(100) NOT NULL UNIQUE,

  slug VARCHAR(120) NOT NULL UNIQUE,

  category VARCHAR(100),

  icon_url TEXT,

  website_url TEXT,

  is_active BOOLEAN NOT NULL DEFAULT TRUE,

  display_order INTEGER NOT NULL DEFAULT 0,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_technologies_updated_at ON technologies;

CREATE TRIGGER trg_technologies_updated_at
BEFORE UPDATE ON technologies
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- PROJECT TECHNOLOGIES
-- ============================================================

CREATE TABLE IF NOT EXISTS project_technologies (
  project_id UUID NOT NULL,
  technology_id UUID NOT NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (
    project_id,
    technology_id
  ),

  CONSTRAINT fk_project_technologies_project
    FOREIGN KEY (project_id)
    REFERENCES projects(id)
    ON DELETE CASCADE,

  CONSTRAINT fk_project_technologies_technology
    FOREIGN KEY (technology_id)
    REFERENCES technologies(id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_technologies_project
ON project_technologies(project_id);

CREATE INDEX IF NOT EXISTS idx_project_technologies_technology
ON project_technologies(technology_id);

-- ============================================================
-- EXPERIENCES
-- ============================================================

CREATE TABLE IF NOT EXISTS experiences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  company_name VARCHAR(200),

  position VARCHAR(200) NOT NULL,

  title VARCHAR(200),

  description TEXT,

  location VARCHAR(200),

  start_date DATE NOT NULL,
  end_date DATE,

  is_current BOOLEAN NOT NULL DEFAULT FALSE,

  is_confidential BOOLEAN NOT NULL DEFAULT FALSE,

  company_visible BOOLEAN NOT NULL DEFAULT TRUE,

  display_order INTEGER NOT NULL DEFAULT 0,

  is_published BOOLEAN NOT NULL DEFAULT TRUE,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_experience_dates
    CHECK (
      end_date IS NULL
      OR end_date >= start_date
    )
);

CREATE INDEX IF NOT EXISTS idx_experiences_published
ON experiences(is_published);

CREATE INDEX IF NOT EXISTS idx_experiences_dates
ON experiences(start_date, end_date);

DROP TRIGGER IF EXISTS trg_experiences_updated_at ON experiences;

CREATE TRIGGER trg_experiences_updated_at
BEFORE UPDATE ON experiences
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- CERTIFICATIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS certifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  title VARCHAR(255) NOT NULL,

  institution VARCHAR(255) NOT NULL,

  description TEXT,

  issued_date DATE,

  expiration_date DATE,

  credential_id VARCHAR(255),

  credential_url TEXT,

  certificate_url TEXT,

  logo_url TEXT,

  is_featured BOOLEAN NOT NULL DEFAULT FALSE,

  is_published BOOLEAN NOT NULL DEFAULT TRUE,

  display_order INTEGER NOT NULL DEFAULT 0,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_certification_dates
    CHECK (
      expiration_date IS NULL
      OR issued_date IS NULL
      OR expiration_date >= issued_date
    )
);

CREATE INDEX IF NOT EXISTS idx_certifications_published
ON certifications(is_published);

CREATE INDEX IF NOT EXISTS idx_certifications_featured
ON certifications(is_featured);

DROP TRIGGER IF EXISTS trg_certifications_updated_at ON certifications;

CREATE TRIGGER trg_certifications_updated_at
BEFORE UPDATE ON certifications
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- FIN MIGRATION
-- ============================================================