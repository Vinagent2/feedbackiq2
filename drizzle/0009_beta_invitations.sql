CREATE TABLE IF NOT EXISTS beta_invitations (
  digest text PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  email text NOT NULL,
  role role NOT NULL,
  expires_at timestamptz NOT NULL
);--> statement-breakpoint
ALTER TABLE beta_invitations ENABLE ROW LEVEL SECURITY;
