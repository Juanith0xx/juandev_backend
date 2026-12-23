ALTER TABLE commercial_projects ADD COLUMN workflow jsonb;
CREATE TABLE project_workflow_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  phases jsonb NOT NULL,
  UNIQUE(user_id,name)
);
