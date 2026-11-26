ALTER TABLE public.beta_ai_usage ADD COLUMN kind text NOT NULL DEFAULT 'feedback' CHECK (kind IN ('feedback','digest','audio'));
