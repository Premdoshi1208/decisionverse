import { Pool, QueryResult, QueryResultRow } from 'pg';

let pool: Pool | null = null;
let schemaInitialized = false;

export function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL environment variable is required');
    }
    pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000,
      ssl: connectionString.includes('localhost')
        ? false
        : { rejectUnauthorized: false },
    });
  }
  return pool;
}

export const MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS dv_guest_sessions (
  session_id VARCHAR(128) PRIMARY KEY,
  display_name VARCHAR(120) DEFAULT 'Executive Guest',
  organization VARCHAR(160) DEFAULT 'Venture Labs',
  preferences_json JSONB DEFAULT '{}'::jsonb,
  api_calls_used INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_active_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dv_knowledge_documents (
  id VARCHAR(64) PRIMARY KEY,
  session_id VARCHAR(128) NOT NULL,
  meeting_id VARCHAR(64),
  filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) DEFAULT 'text/plain',
  size_bytes INTEGER DEFAULT 0,
  content_text TEXT NOT NULL,
  summary TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dv_docs_session ON dv_knowledge_documents(session_id);
CREATE INDEX IF NOT EXISTS idx_dv_docs_meeting ON dv_knowledge_documents(meeting_id);

CREATE TABLE IF NOT EXISTS dv_meetings (
  id VARCHAR(64) PRIMARY KEY,
  session_id VARCHAR(128) NOT NULL,
  title VARCHAR(255) NOT NULL,
  challenge TEXT NOT NULL,
  company_context TEXT DEFAULT '',
  objective VARCHAR(255) NOT NULL,
  selected_executives JSONB NOT NULL DEFAULT '["cfo","cto","marketing","risk","operations"]'::jsonb,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  current_stage VARCHAR(64) NOT NULL DEFAULT 'objective_aligned',
  completed_stages JSONB NOT NULL DEFAULT '["objective_aligned"]'::jsonb,
  round_count INTEGER NOT NULL DEFAULT 0,
  max_rounds INTEGER NOT NULL DEFAULT 8,
  intelligence_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  agent_states_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  sample_mode BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dv_meetings_session ON dv_meetings(session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dv_messages (
  id VARCHAR(64) PRIMARY KEY,
  meeting_id VARCHAR(64) NOT NULL REFERENCES dv_meetings(id) ON DELETE CASCADE,
  session_id VARCHAR(128) NOT NULL,
  sender_type VARCHAR(32) NOT NULL,
  agent_id VARCHAR(32),
  sender_name VARCHAR(120) NOT NULL,
  sender_role VARCHAR(120) NOT NULL,
  addressed_to VARCHAR(64),
  content TEXT NOT NULL,
  stance VARCHAR(64) DEFAULT 'analysis',
  round_number INTEGER DEFAULT 1,
  citations_json JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dv_messages_meeting ON dv_messages(meeting_id, created_at ASC);

CREATE TABLE IF NOT EXISTS dv_tool_calls (
  id VARCHAR(64) PRIMARY KEY,
  meeting_id VARCHAR(64) NOT NULL REFERENCES dv_meetings(id) ON DELETE CASCADE,
  session_id VARCHAR(128) NOT NULL,
  agent_id VARCHAR(32) NOT NULL,
  agent_name VARCHAR(120) NOT NULL,
  tool_name VARCHAR(64) NOT NULL,
  input_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(32) NOT NULL DEFAULT 'completed',
  duration_ms INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dv_tools_meeting ON dv_tool_calls(meeting_id, created_at ASC);

CREATE TABLE IF NOT EXISTS dv_research_sources (
  id VARCHAR(64) PRIMARY KEY,
  meeting_id VARCHAR(64) NOT NULL REFERENCES dv_meetings(id) ON DELETE CASCADE,
  session_id VARCHAR(128) NOT NULL,
  agent_id VARCHAR(32) NOT NULL,
  tool_call_id VARCHAR(64),
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  snippet TEXT NOT NULL,
  source_type VARCHAR(32) DEFAULT 'web',
  relevance_score NUMERIC(4,2) DEFAULT 0.90,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dv_sources_meeting ON dv_research_sources(meeting_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dv_decision_reports (
  id VARCHAR(64) PRIMARY KEY,
  meeting_id VARCHAR(64) UNIQUE NOT NULL REFERENCES dv_meetings(id) ON DELETE CASCADE,
  session_id VARCHAR(128) NOT NULL,
  executive_summary TEXT NOT NULL,
  business_problem TEXT NOT NULL,
  key_findings JSONB NOT NULL DEFAULT '[]'::jsonb,
  executive_perspectives JSONB NOT NULL DEFAULT '[]'::jsonb,
  agreements JSONB NOT NULL DEFAULT '[]'::jsonb,
  disagreements JSONB NOT NULL DEFAULT '[]'::jsonb,
  final_recommendation TEXT NOT NULL,
  supporting_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  risks_and_uncertainties JSONB NOT NULL DEFAULT '[]'::jsonb,
  actionable_next_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence_level VARCHAR(64) DEFAULT 'High — Multi-Agent Consensus with Risk Guardrails',
  disclaimer TEXT NOT NULL DEFAULT 'DecisionVerse recommendations synthesize autonomous AI executive analysis and verified research to support—never replace—human executive judgment and fiduciary responsibility.',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dv_reports_session ON dv_decision_reports(session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dv_usage_guardrails (
  day_key VARCHAR(16) PRIMARY KEY,
  total_llm_calls INTEGER DEFAULT 0,
  total_tts_calls INTEGER DEFAULT 0,
  total_stt_calls INTEGER DEFAULT 0,
  total_search_calls INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
`;

export async function ensureSchema(): Promise<void> {
  if (schemaInitialized) return;
  const p = getPool();
  await p.query(MIGRATION_SQL);
  schemaInitialized = true;
}

export async function query<T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<QueryResult<T>> {
  await ensureSchema();
  const p = getPool();
  return p.query<T>(text, params);
}
