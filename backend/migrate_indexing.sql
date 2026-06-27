-- Migration: Add Google Indexing API tracking columns
ALTER TABLE links ADD COLUMN IF NOT EXISTS indexing_status TEXT DEFAULT 'not_submitted';
ALTER TABLE links ADD COLUMN IF NOT EXISTS indexed_at TIMESTAMPTZ;
ALTER TABLE links ADD COLUMN IF NOT EXISTS indexing_error TEXT;

-- Index for querying by indexing status efficiently
CREATE INDEX IF NOT EXISTS idx_links_indexing_status ON links(indexing_status);
