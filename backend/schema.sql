CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS links (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url           TEXT NOT NULL UNIQUE,
  url_hash      CHAR(32) NOT NULL,
  domain        TEXT,
  title         TEXT,
  description   TEXT,
  content       TEXT,
  summary       TEXT,          -- AI generated
  category      TEXT,          -- AI classified
  quality_score FLOAT,         -- AI scored 0-1
  language      CHAR(5),
  word_count    INT,
  embedding     vector,        -- pgvector (flexible dimensions)
  status        TEXT DEFAULT 'pending',
  http_status   INT,
  error_message TEXT,
  error_solution TEXT,
  crawled_at    TIMESTAMPTZ,
  batch_id      TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS links_url_hash_idx ON links(url_hash);
CREATE INDEX IF NOT EXISTS links_domain_idx ON links(domain);
CREATE INDEX IF NOT EXISTS links_status_idx ON links(status);
CREATE INDEX IF NOT EXISTS links_batch_id_idx ON links(batch_id);
CREATE INDEX IF NOT EXISTS links_crawled_at_idx ON links(crawled_at DESC);
