ALTER TABLE quote_history
  ADD COLUMN status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','sent','accepted','rejected')),
  ADD COLUMN rejection_reason varchar(300),
  ADD COLUMN issued_at timestamptz;
UPDATE quote_history SET status='sent' WHERE action='sent';
CREATE INDEX quote_history_ref ON quote_history(user_id,(snapshot->>'ref'),created_at DESC);
CREATE VIEW quote_versions AS
WITH versions AS (
  SELECT *, (coalesce(issued_at,created_at) AT TIME ZONE 'America/Santiago')::date
    + (snapshot->>'days')::integer AS deadline,
    row_number() OVER (PARTITION BY user_id,snapshot->>'ref'
      ORDER BY (action='pdf') ASC,created_at DESC,id DESC) AS revision_rank
  FROM quote_history
)
SELECT *, CASE WHEN status='sent' AND deadline < (now() AT TIME ZONE 'America/Santiago')::date
  THEN 'expired' ELSE status END AS commercial_status
FROM versions;
