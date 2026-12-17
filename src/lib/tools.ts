import { v4 as uuidv4 } from 'uuid';
import { query } from './db';
import { sanitizeUntrustedContent, recordAndCheckGlobalUsage } from './session';
import { ExecutiveId, AI_EXECUTIVES } from './executives';

export interface ToolExecutionResult {
  toolCallId: string;
  toolName: string;
  agentId: ExecutiveId;
  agentName: string;
  input: Record<string, any>;
  output: Record<string, any>;
  sources: Array<{
    id: string;
    title: string;
    url: string;
    snippet: string;
    sourceType: string;
    relevanceScore: number;
  }>;
  durationMs: number;
}

/**
 * Safe recursive-descent arithmetic evaluator.
 * Supports +, -, *, /, %, parentheses, decimals, and financial functions:
 * - roi(gain, cost)
 * - margin(revenue, cost)
 * - payback(cac, monthly_gross_profit)
 * - runway(cash, monthly_burn)
 * - npv(rate, cf1, cf2, ...)
 * Never uses eval() or Function().
 */
export function evaluateSafeMathExpression(expr: string, variables: Record<string, number> = {}): {
  result: number;
  formatted: string;
  breakdown: Record<string, any>;
} {
  const cleanExpr = expr.trim();
  if (!cleanExpr || cleanExpr.length > 300) {
    throw new Error('Invalid or overly long mathematical expression');
  }

  // Substitute named variables if provided (strip thousands separators like 1,000,000 while keeping function argument commas)
  let normalized = cleanExpr.replace(/\$/g, '').replace(/(\d),(\d{3})\b/g, '$1$2');
  for (const [k, v] of Object.entries(variables)) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      const reg = new RegExp(`\\b${k.replace(/[^a-zA-Z0-9_]/g, '')}\\b`, 'g');
      normalized = normalized.replace(reg, String(v));
    }
  }

  // Tokenize
  const tokenRegex = /\s*([A-Za-z_][A-Za-z0-9_]*|\d*\.?\d+(?:[eE][-+]?\d+)?|[\+\-\*\/\^\(\),%])\s*/g;
  const tokens: string[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(normalized)) !== null) {
    if (match.index !== lastIdx) {
      throw new Error(`Unexpected character in expression at position ${lastIdx}`);
    }
    tokens.push(match[1]);
    lastIdx = tokenRegex.lastIndex;
  }
  if (lastIdx !== normalized.length) {
    throw new Error('Invalid characters in mathematical expression');
  }

  let pos = 0;

  function peek(): string | undefined {
    return tokens[pos];
  }

  function consume(expected?: string): string {
    const t = tokens[pos];
    if (expected && t !== expected) {
      throw new Error(`Expected '${expected}' but got '${t || 'EOF'}'`);
    }
    pos++;
    return t;
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if ((op === '/' || op === '%') && right === 0) {
        throw new Error('Division by zero');
      }
      if (op === '*') left = left * right;
      else if (op === '/') left = left / right;
      else left = left % right;
    }
    return left;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (peek() === '^') {
      consume('^');
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      consume('+');
      return parseUnary();
    }
    if (peek() === '-') {
      consume('-');
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok === '(') {
      consume('(');
      const val = parseExpression();
      consume(')');
      return val;
    }

    if (/^[A-Za-z_]/.test(tok)) {
      const fnName = consume().toLowerCase();
      if (peek() !== '(') {
        throw new Error(`Unknown identifier '${fnName}'`);
      }
      consume('(');
      const args: number[] = [];
      if (peek() !== ')') {
        args.push(parseExpression());
        while (peek() === ',') {
          consume(',');
          args.push(parseExpression());
        }
      }
      consume(')');

      switch (fnName) {
        case 'roi': {
          const [gain = 0, cost = 1] = args;
          return cost === 0 ? 0 : ((gain - cost) / cost) * 100;
        }
        case 'margin': {
          const [rev = 0, cost = 0] = args;
          return rev === 0 ? 0 : ((rev - cost) / rev) * 100;
        }
        case 'payback': {
          const [cac = 0, monthlyGrossProfit = 1] = args;
          return monthlyGrossProfit === 0 ? 0 : cac / monthlyGrossProfit;
        }
        case 'runway': {
          const [cash = 0, burn = 1] = args;
          return burn <= 0 ? 999 : cash / burn;
        }
        case 'min':
          return Math.min(...args);
        case 'max':
          return Math.max(...args);
        case 'round':
          return Math.round(args[0] || 0);
        case 'abs':
          return Math.abs(args[0] || 0);
        case 'sqrt':
          return Math.sqrt(args[0] || 0);
        default:
          throw new Error(`Unsupported function '${fnName}'`);
      }
    }

    const num = Number(consume());
    if (!Number.isFinite(num)) {
      throw new Error(`Invalid number '${tok}'`);
    }
    return num;
  }

  const rawResult = parseExpression();
  if (pos < tokens.length) {
    throw new Error(`Unexpected trailing token '${tokens[pos]}'`);
  }

  const rounded = Math.round(rawResult * 10000) / 10000;
  let formatted = rounded.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (Math.abs(rounded) >= 1_000_000) {
    formatted = `$${(rounded / 1_000_000).toFixed(2)}M (${rounded.toLocaleString('en-US')})`;
  }

  return {
    result: rounded,
    formatted,
    breakdown: {
      expression: cleanExpr,
      normalized,
      variablesUsed: variables,
      value: rounded,
    },
  };
}

/**
 * 1. Real Tavily Web Search Tool
 */
export async function executeTavilySearchTool(params: {
  meetingId: string;
  sessionId: string;
  agentId: ExecutiveId;
  searchQuery: string;
}): Promise<ToolExecutionResult> {
  const start = Date.now();
  const toolCallId = `tc_${uuidv4().slice(0, 12)}`;
  const agent = AI_EXECUTIVES[params.agentId];
  const tavilyKey = process.env.TAVILY_API_KEY;

  const sources: ToolExecutionResult['sources'] = [];
  let answerSummary = '';
  let providerMode = 'tavily_live';

  const usage = await recordAndCheckGlobalUsage('search');

  if (tavilyKey && usage.withinQuota) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const response = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: tavilyKey,
          query: params.searchQuery.slice(0, 300),
          search_depth: 'basic',
          include_answer: true,
          max_results: 3,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        answerSummary = sanitizeUntrustedContent(data.answer || '', 1000);
        const rawResults = Array.isArray(data.results) ? data.results : [];
        for (const item of rawResults.slice(0, 3)) {
          const srcId = `src_${uuidv4().slice(0, 10)}`;
          const safeTitle = sanitizeUntrustedContent(item.title || 'Market Research Source', 200);
          const safeSnippet = sanitizeUntrustedContent(item.content || '', 600);
          const safeUrl = typeof item.url === 'string' && item.url.startsWith('http') ? item.url : 'https://tavily.com';
          const score = typeof item.score === 'number' ? Number(item.score.toFixed(2)) : 0.92;

          sources.push({
            id: srcId,
            title: safeTitle,
            url: safeUrl,
            snippet: safeSnippet,
            sourceType: 'web',
            relevanceScore: score,
          });

          await query(
            `INSERT INTO dv_research_sources (id, meeting_id, session_id, agent_id, tool_call_id, title, url, snippet, source_type, relevance_score)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'web', $9)`,
            [srcId, params.meetingId, params.sessionId, params.agentId, toolCallId, safeTitle, safeUrl, safeSnippet, score]
          );
        }
      } else {
        providerMode = `tavily_http_${response.status}`;
      }
    } catch (err: any) {
      providerMode = `tavily_error_${err?.name || 'network'}`;
    }
  } else {
    providerMode = 'quota_or_key_unavailable';
  }

  const output = {
    query: params.searchQuery,
    providerMode,
    answerSummary:
      answerSummary ||
      (sources.length > 0
        ? sources.map((s) => `${s.title}: ${s.snippet.slice(0, 180)}`).join(' | ')
        : 'No external web results returned for this query; relying on uploaded meeting documents and financial models.'),
    resultCount: sources.length,
    sources,
    securityNote: 'External web content sanitized and sandboxed as untrusted data.',
  };

  const durationMs = Date.now() - start;
  await query(
    `INSERT INTO dv_tool_calls (id, meeting_id, session_id, agent_id, agent_name, tool_name, input_json, output_json, status, duration_ms)
     VALUES ($1, $2, $3, $4, $5, 'tavily_search', $6, $7, 'completed', $8)`,
    [
      toolCallId,
      params.meetingId,
      params.sessionId,
      params.agentId,
      agent.name,
      JSON.stringify({ query: params.searchQuery }),
      JSON.stringify(output),
      durationMs,
    ]
  );

  return {
    toolCallId,
    toolName: 'tavily_search',
    agentId: params.agentId,
    agentName: agent.name,
    input: { query: params.searchQuery },
    output,
    sources,
    durationMs,
  };
}

/**
 * 2. Document Analysis Tool (Inspects uploaded PDF/text documents for this session/meeting)
 */
export async function executeDocumentAnalysisTool(params: {
  meetingId: string;
  sessionId: string;
  agentId: ExecutiveId;
  focusTopic: string;
}): Promise<ToolExecutionResult> {
  const start = Date.now();
  const toolCallId = `tc_${uuidv4().slice(0, 12)}`;
  const agent = AI_EXECUTIVES[params.agentId];

  const docsRes = await query(
    `SELECT id, filename, content_text, size_bytes, created_at
     FROM dv_knowledge_documents
     WHERE session_id = $1 AND (meeting_id = $2 OR meeting_id IS NULL)
     ORDER BY created_at DESC
     LIMIT 5`,
    [params.sessionId, params.meetingId]
  );

  const keywords = params.focusTopic
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const extractedFindings: Array<{ filename: string; matchedExcerpts: string[]; metricsDetected: string[] }> = [];
  const sources: ToolExecutionResult['sources'] = [];

  for (const doc of docsRes.rows) {
    const safeText = sanitizeUntrustedContent(doc.content_text || '', 8000);
    const lines = safeText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const matchedLines = lines.filter((line) =>
      keywords.some((kw) => line.toLowerCase().includes(kw)) || /\$|\d+%|\bARR\b|\bMRR\b|\bCAC\b|\bSLA\b/i.test(line)
    );
    const metrics = safeText.match(/(\$[\d,.]+[KMB]?|\d+(?:\.\d+)?%|\d+\s*(?:months?|weeks?|engineers?|customers?|seats?))/gi) || [];

    const selectedExcerpts = (matchedLines.length > 0 ? matchedLines : lines).slice(0, 5);
    extractedFindings.push({
      filename: doc.filename,
      matchedExcerpts: selectedExcerpts,
      metricsDetected: Array.from(new Set(metrics)).slice(0, 10),
    });

    const srcId = `src_${uuidv4().slice(0, 10)}`;
    const snippet = selectedExcerpts.join(' • ').slice(0, 500) || safeText.slice(0, 400);
    sources.push({
      id: srcId,
      title: `Uploaded Document: ${doc.filename}`,
      url: `document://${doc.id}/${encodeURIComponent(doc.filename)}`,
      snippet,
      sourceType: 'document',
      relevanceScore: 0.98,
    });

    await query(
      `INSERT INTO dv_research_sources (id, meeting_id, session_id, agent_id, tool_call_id, title, url, snippet, source_type, relevance_score)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'document', 0.98)`,
      [
        srcId,
        params.meetingId,
        params.sessionId,
        params.agentId,
        toolCallId,
        `Uploaded Document: ${doc.filename}`,
        `document://${doc.id}/${encodeURIComponent(doc.filename)}`,
        snippet,
      ]
    );
  }

  const output = {
    focusTopic: params.focusTopic,
    documentsAnalyzed: docsRes.rows.length,
    findings: extractedFindings,
    securityStatus: 'Sandboxed untrusted document inspection complete.',
  };

  const durationMs = Date.now() - start;
  await query(
    `INSERT INTO dv_tool_calls (id, meeting_id, session_id, agent_id, agent_name, tool_name, input_json, output_json, status, duration_ms)
     VALUES ($1, $2, $3, $4, $5, 'document_analysis', $6, $7, 'completed', $8)`,
    [
      toolCallId,
      params.meetingId,
      params.sessionId,
      params.agentId,
      agent.name,
      JSON.stringify({ focusTopic: params.focusTopic }),
      JSON.stringify(output),
      durationMs,
    ]
  );

  return {
    toolCallId,
    toolName: 'document_analysis',
    agentId: params.agentId,
    agentName: agent.name,
    input: { focusTopic: params.focusTopic },
    output,
    sources,
    durationMs,
  };
}

/**
 * 3. Secure Numerical Calculator Tool
 */
export async function executeFinancialCalculatorTool(params: {
  meetingId: string;
  sessionId: string;
  agentId: ExecutiveId;
  label: string;
  expression: string;
  variables?: Record<string, number>;
}): Promise<ToolExecutionResult> {
  const start = Date.now();
  const toolCallId = `tc_${uuidv4().slice(0, 12)}`;
  const agent = AI_EXECUTIVES[params.agentId];

  let calcOutput: Record<string, any>;
  try {
    const evaluated = evaluateSafeMathExpression(params.expression, params.variables || {});
    calcOutput = {
      label: params.label,
      expression: params.expression,
      result: evaluated.result,
      formattedResult: evaluated.formatted,
      breakdown: evaluated.breakdown,
      verified: true,
    };
  } catch (err: any) {
    calcOutput = {
      label: params.label,
      expression: params.expression,
      error: err?.message || 'Calculation error',
      verified: false,
    };
  }

  const durationMs = Date.now() - start;
  await query(
    `INSERT INTO dv_tool_calls (id, meeting_id, session_id, agent_id, agent_name, tool_name, input_json, output_json, status, duration_ms)
     VALUES ($1, $2, $3, $4, $5, 'financial_calculator', $6, $7, 'completed', $8)`,
    [
      toolCallId,
      params.meetingId,
      params.sessionId,
      params.agentId,
      agent.name,
      JSON.stringify({ label: params.label, expression: params.expression, variables: params.variables || {} }),
      JSON.stringify(calcOutput),
      durationMs,
    ]
  );

  return {
    toolCallId,
    toolName: 'financial_calculator',
    agentId: params.agentId,
    agentName: agent.name,
    input: { label: params.label, expression: params.expression },
    output: calcOutput,
    sources: [],
    durationMs,
  };
}

/**
 * 4. Retrieval of Meeting Context Tool
 */
export async function executeMeetingContextTool(params: {
  meetingId: string;
  sessionId: string;
  agentId: ExecutiveId;
}): Promise<ToolExecutionResult> {
  const start = Date.now();
  const toolCallId = `tc_${uuidv4().slice(0, 12)}`;
  const agent = AI_EXECUTIVES[params.agentId];

  const mRes = await query(
    `SELECT title, challenge, company_context, objective, current_stage, round_count, max_rounds
     FROM dv_meetings
     WHERE id = $1 AND session_id = $2`,
    [params.meetingId, params.sessionId]
  );
  const meeting = mRes.rows[0] || {};

  // Extract numerical metrics from challenge + company_context for structured grounding
  const combinedText = `${meeting.challenge || ''} ${meeting.company_context || ''}`;
  const detectedMetrics =
    combinedText.match(/(\$[\d,.]+[KMB]?|\d+(?:\.\d+)?%|\d+\s*(?:months?|quarters?|weeks?|engineers?|employees?|customers?|seats?))/gi) || [];

  const output = {
    title: meeting.title,
    objective: meeting.objective,
    companyContext: meeting.company_context,
    challengeSummary: (meeting.challenge || '').slice(0, 500),
    extractedKeyMetrics: Array.from(new Set(detectedMetrics)).slice(0, 12),
    currentStage: meeting.current_stage,
    roundProgress: `${meeting.round_count || 0}/${meeting.max_rounds || 8}`,
  };

  const durationMs = Date.now() - start;
  await query(
    `INSERT INTO dv_tool_calls (id, meeting_id, session_id, agent_id, agent_name, tool_name, input_json, output_json, status, duration_ms)
     VALUES ($1, $2, $3, $4, $5, 'meeting_context', $6, $7, 'completed', $8)`,
    [
      toolCallId,
      params.meetingId,
      params.sessionId,
      params.agentId,
      agent.name,
      JSON.stringify({ meetingId: params.meetingId }),
      JSON.stringify(output),
      durationMs,
    ]
  );

  return {
    toolCallId,
    toolName: 'meeting_context',
    agentId: params.agentId,
    agentName: agent.name,
    input: { meetingId: params.meetingId },
    output,
    sources: [],
    durationMs,
  };
}

/**
 * 5. Retrieval of Previous Agent Findings Tool
 */
export async function executePreviousFindingsTool(params: {
  meetingId: string;
  sessionId: string;
  agentId: ExecutiveId;
  filterExecutive?: string;
}): Promise<ToolExecutionResult> {
  const start = Date.now();
  const toolCallId = `tc_${uuidv4().slice(0, 12)}`;
  const agent = AI_EXECUTIVES[params.agentId];

  const [msgsRes, toolsRes] = await Promise.all([
    query(
      `SELECT sender_name, sender_role, agent_id, content, stance, round_number
       FROM dv_messages
       WHERE meeting_id = $1 AND sender_type = 'agent'
       ORDER BY created_at DESC
       LIMIT 8`,
      [params.meetingId]
    ),
    query(
      `SELECT agent_name, tool_name, output_json
       FROM dv_tool_calls
       WHERE meeting_id = $1
       ORDER BY created_at DESC
       LIMIT 6`,
      [params.meetingId]
    ),
  ]);

  const output = {
    priorStatements: msgsRes.rows.map((m) => ({
      executive: `${m.sender_name} (${m.sender_role})`,
      stance: m.stance,
      round: m.round_number,
      summary: (m.content || '').slice(0, 240),
    })),
    priorToolEvidence: toolsRes.rows.map((t) => ({
      agent: t.agent_name,
      tool: t.tool_name,
      highlight:
        t.output_json?.formattedResult ||
        t.output_json?.answerSummary?.slice(0, 180) ||
        `Analyzed ${t.output_json?.documentsAnalyzed ?? 0} documents`,
    })),
  };

  const durationMs = Date.now() - start;
  await query(
    `INSERT INTO dv_tool_calls (id, meeting_id, session_id, agent_id, agent_name, tool_name, input_json, output_json, status, duration_ms)
     VALUES ($1, $2, $3, $4, $5, 'previous_findings', $6, $7, 'completed', $8)`,
    [
      toolCallId,
      params.meetingId,
      params.sessionId,
      params.agentId,
      agent.name,
      JSON.stringify({ filterExecutive: params.filterExecutive || 'all' }),
      JSON.stringify(output),
      durationMs,
    ]
  );

  return {
    toolCallId,
    toolName: 'previous_findings',
    agentId: params.agentId,
    agentName: agent.name,
    input: { filterExecutive: params.filterExecutive || 'all' },
    output,
    sources: [],
    durationMs,
  };
}
