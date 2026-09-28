-- Knowledge index (CLAUDE.md Section 7.1)
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE documents (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      text NOT NULL,
  source_uri     text NOT NULL,
  title          text NOT NULL,
  doc_type       text,             -- policy | product | faq | fee_schedule | general
  product        text,             -- savings | checking | time_deposit | housing_loan | ...
  language       text DEFAULT 'en',
  effective_date date,
  content_hash   text NOT NULL,
  status         text NOT NULL DEFAULT 'active',  -- active | superseded
  created_at     timestamptz DEFAULT now(),
  updated_at     timestamptz DEFAULT now()
);

CREATE TABLE chunks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  uuid REFERENCES documents(id) ON DELETE CASCADE,
  tenant_id    text NOT NULL,
  chunk_index  int NOT NULL,
  section      text,
  content      text NOT NULL,
  embedding    vector(1024) NOT NULL,
  tsv          tsvector GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
  metadata     jsonb DEFAULT '{}'
);

CREATE INDEX ON chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX ON chunks USING gin (tsv);
CREATE INDEX ON chunks (tenant_id);
