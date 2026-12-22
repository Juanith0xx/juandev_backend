CREATE TABLE gmail_connections (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  sender text NOT NULL,
  encrypted_token text,
  oauth_state uuid UNIQUE,
  expires_at timestamptz
);
