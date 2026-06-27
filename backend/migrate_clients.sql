-- Client workspaces
CREATE TABLE IF NOT EXISTS clients (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  slug       TEXT NOT NULL UNIQUE,
  color      TEXT NOT NULL DEFAULT '#c5c6ca',
  notes      TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Add client columns to links
ALTER TABLE links ADD COLUMN IF NOT EXISTS client_id   UUID REFERENCES clients(id) ON DELETE SET NULL;
ALTER TABLE links ADD COLUMN IF NOT EXISTS client_slug TEXT;

CREATE INDEX IF NOT EXISTS links_client_id_idx   ON links(client_id);
CREATE INDEX IF NOT EXISTS links_client_slug_idx ON links(client_slug);

-- Seed a default "Global" client for pre-existing links
INSERT INTO clients (name, slug, color, notes)
VALUES ('Global', 'global', '#8f9194', 'Default workspace for uncategorized URLs')
ON CONFLICT (slug) DO NOTHING;

-- Assign existing links to Global client
UPDATE links SET
  client_slug = 'global',
  client_id   = (SELECT id FROM clients WHERE slug = 'global')
WHERE client_id IS NULL;
