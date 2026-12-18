CREATE TABLE IF NOT EXISTS password_resets (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id),
 expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS incidents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL, severity text NOT NULL,
 state text NOT NULL CHECK(state IN ('OPEN','RECOVERED')), description text NOT NULL, root_cause text,
 resolution text, verification text, detected_at timestamptz NOT NULL DEFAULT now(),
 actor_id uuid NOT NULL REFERENCES users(id)
);
