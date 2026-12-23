CREATE TABLE quote_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  action text NOT NULL CHECK (action IN ('saved','pdf','sent')),
  total numeric NOT NULL,
  snapshot jsonb NOT NULL
);
CREATE INDEX quote_history_owner_date ON quote_history(user_id,created_at DESC,id DESC);
