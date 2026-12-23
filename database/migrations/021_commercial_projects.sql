CREATE TABLE commercial_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quote_id uuid NOT NULL REFERENCES quote_history(id),
  ref text NOT NULL,
  name text NOT NULL,
  starts date,
  deadline date,
  stage text NOT NULL DEFAULT 'pending' CHECK (stage IN ('pending','active','review','waiting','done','cancelled')),
  progress integer NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
  paid numeric NOT NULL DEFAULT 0 CHECK(paid>=0),
  events jsonb NOT NULL DEFAULT '[]',
  revision integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(deadline>=starts),
  UNIQUE(user_id,ref)
);
