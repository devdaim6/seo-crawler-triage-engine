CREATE TABLE IF NOT EXISTS seo_audits (
  link_id UUID PRIMARY KEY REFERENCES links(id) ON DELETE CASCADE,
  
  -- PageSpeed Data (Lighthouse)
  ps_performance INT,
  ps_accessibility INT,
  ps_best_practices INT,
  ps_seo INT,
  lcp_ms INT,
  cls_score FLOAT,
  
  -- Technical DOM Data
  title_length INT,
  meta_desc_length INT,
  h1_count INT,
  has_schema BOOLEAN,
  internal_links INT,
  external_links INT,
  
  -- AI Data
  search_intent TEXT,
  eeat_score INT,
  ai_recommendations JSONB,
  
  audited_at TIMESTAMPTZ DEFAULT now()
);
