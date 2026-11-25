CREATE TABLE beta_ai_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  item_id uuid NOT NULL,
  units integer NOT NULL CHECK (units BETWEEN 1 AND 50),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  settled boolean NOT NULL DEFAULT false,
  UNIQUE(workspace_id, item_id)
);
--> statement-breakpoint
ALTER TABLE beta_ai_usage ENABLE ROW LEVEL SECURITY;
