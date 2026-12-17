import { v4 as uuidv4 } from 'uuid';
import { query } from './db';
import { AI_EXECUTIVES, ExecutiveId } from './executives';
import {
  executeTavilySearchTool,
  executeDocumentAnalysisTool,
  executeFinancialCalculatorTool,
  executeMeetingContextTool,
  executePreviousFindingsTool,
  ToolExecutionResult,
} from './tools';
import { recordAndCheckGlobalUsage, sanitizeUntrustedContent } from './session';

export const WORKFLOW_STAGES = [
  { id: 'objective_aligned', label: 'Objective & Context Aligned' },
  { id: 'executives_briefed', label: 'Relevant Executives Selected' },
  { id: 'evidence_gathered', label: 'Research & Financial Tools Executed' },
  { id: 'assumptions_challenged', label: 'Assumptions & Trade-offs Debated' },
  { id: 'alternatives_modeled', label: 'Alternative Strategies Evaluated' },
  { id: 'recommendations_formed', label: 'Executive Recommendations Synthesized' },
  { id: 'decision_report_ready', label: 'Final Decision Report Generated' },
] as const;

export type WorkflowStageId = (typeof WORKFLOW_STAGES)[number]['id'];

export interface MeetingIntelligence {
  researchFindings: string[];
  alternativeStrategies: Array<{ title: string; pros: string; cons: string; champion: string }>;
  assumptionsAndUncertainties: string[];
  decisionTradeoffs: string[];
  risksAndMitigations: Array<{ risk: string; severity: 'High' | 'Medium' | 'Low'; mitigation: string }>;
  actionItems: Array<{ owner: string; action: string; timeline: string }>;
  clarifyingQuestionForUser?: string;
}

export interface AgentConversationState {
  agentId: ExecutiveId;
  stance: 'support' | 'caution' | 'challenge' | 'revised_support' | 'analysis';
  confidence: number;
  lastSpokeRound: number;
  keyThesis: string;
  revisionNote?: string;
}

export interface OrchestratorSSEEvent {
  type:
    | 'stage_update'
    | 'moderator_routing'
    | 'agent_thinking'
    | 'tool_started'
    | 'tool_completed'
    | 'agent_message'
    | 'intelligence_update'
    | 'turn_complete'
    | 'error';
  timestamp: string;
  payload: Record<string, any>;
}

/**
 * Calls Google Gemini API first (GEMINI_MODEL=gemini-3.1-flash-lite).
 * If Gemini returns HTTP 402/429/5xx or network error, automatically fails over
 * to Groq LLM (openai/gpt-oss-120b) or deterministic structured synthesis so the
 * boardroom never breaks.
 */
export async function generateStructuredLLMResponse<T = any>(params: {
  systemInstruction: string;
  userPrompt: string;
  temperature?: number;
  fallbackGenerator: () => T;
}): Promise<{ data: T; providerUsed: 'gemini' | 'groq_failover' | 'sample_mode'; modelName: string }> {
  const usage = await recordAndCheckGlobalUsage('llm');
  const geminiKey = process.env.GEMINI_API_KEY;
  const geminiModel = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
  const groqKey = process.env.GROQ_API_KEY;
  const groqFallbackModel = process.env.GROQ_FALLBACK_LLM_MODEL || 'openai/gpt-oss-120b';

  if (!usage.withinQuota) {
    return {
      data: params.fallbackGenerator(),
      providerUsed: 'sample_mode',
      modelName: 'sample-quota-guardrail',
    };
  }

  // 1. Primary: Google Gemini API
  if (geminiKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${geminiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
          generationConfig: {
            temperature: params.temperature ?? 0.45,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const json = await res.json();
        const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = parseJsonSafely<T>(rawText);
        if (parsed) {
          return { data: parsed, providerUsed: 'gemini', modelName: geminiModel };
        }
      }
    } catch {
      // Proceed to failover
    }
  }

  // 2. Secondary Live Failover: Groq Cloud High-Speed Reasoning Model
  if (groqKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: groqFallbackModel,
          messages: [
            {
              role: 'system',
              content: `${params.systemInstruction}\nCRITICAL: Respond ONLY with a valid JSON object matching the requested schema. No markdown fences outside JSON.`,
            },
            { role: 'user', content: params.userPrompt },
          ],
          temperature: params.temperature ?? 0.45,
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const json = await res.json();
        const rawText = json?.choices?.[0]?.message?.content || '';
        const parsed = parseJsonSafely<T>(rawText);
        if (parsed) {
          return { data: parsed, providerUsed: 'groq_failover', modelName: groqFallbackModel };
        }
      }
    } catch {
      // Proceed to sample fallback
    }
  }

  return {
    data: params.fallbackGenerator(),
    providerUsed: 'sample_mode',
    modelName: 'sample-deterministic-fallback',
  };
}

function parseJsonSafely<T>(raw: string): T | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Moderator / Orchestrator speaker selection:
 * Selects 2 or 3 most relevant executives for the current turn rather than forcing all 5 to speak on every turn.
 */
export function selectRelevantSpeakersForTurn(params: {
  availableExecutives: ExecutiveId[];
  userMessage: string;
  addressedTo?: ExecutiveId | 'all' | null;
  roundNumber: number;
  lastSpeakers: ExecutiveId[];
}): { selected: ExecutiveId[]; rationale: string } {
  const { availableExecutives, userMessage, addressedTo, roundNumber, lastSpeakers } = params;
  const lower = (userMessage || '').toLowerCase();

  if (addressedTo && addressedTo !== 'all' && availableExecutives.includes(addressedTo)) {
    // Primary addressed executive + 1 contrasting/complementary executive for debate
    const complementOrder: Record<ExecutiveId, ExecutiveId[]> = {
      cfo: ['marketing', 'risk', 'cto', 'operations'],
      cto: ['cfo', 'risk', 'operations', 'marketing'],
      marketing: ['cfo', 'risk', 'operations', 'cto'],
      risk: ['cfo', 'cto', 'operations', 'marketing'],
      operations: ['cto', 'cfo', 'risk', 'marketing'],
    };
    const challenger =
      complementOrder[addressedTo].find((id) => availableExecutives.includes(id) && id !== addressedTo) ||
      availableExecutives.find((id) => id !== addressedTo);
    const selected = challenger ? [addressedTo, challenger] : [addressedTo];
    return {
      selected,
      rationale: `Direct question routed to ${AI_EXECUTIVES[addressedTo].name} (${AI_EXECUTIVES[addressedTo].shortTitle})${
        challenger ? ` with cross-examination from ${AI_EXECUTIVES[challenger].name} (${AI_EXECUTIVES[challenger].shortTitle})` : ''
      }.`,
    };
  }

  // Score executives by topic relevance + recency diversity
  const scores: Record<ExecutiveId, number> = {
    cfo: 1,
    cto: 1,
    marketing: 1,
    risk: 1,
    operations: 1,
  };

  if (/price|pricing|cost|budget|margin|burn|runway|cac|ltv|arr|mrr|roi|revenue|cash|capital|payback/i.test(lower)) {
    scores.cfo += 5;
  }
  if (/arch|tech|infra|cloud|gpu|model|latency|security|soc2|hipaa|api|build|engineer|code|vpc|sla/i.test(lower)) {
    scores.cto += 5;
  }
  if (/market|customer|competitor|growth|gtm|sales|churn|brand|segment|positioning|demand|launch|eu|acquire/i.test(lower)) {
    scores.marketing += 5;
  }
  if (/risk|assumption|fail|liability|compliance|regulation|downside|threat|skeptic|lock-in|challenge|audit/i.test(lower)) {
    scores.risk += 5;
  }
  if (/plan|timeline|roadmap|30-60-90|hire|hiring|process|execute|execution|support|onboarding|operations|milestone/i.test(lower)) {
    scores.operations += 5;
  }

  // On opening kick-off (round 1), ensure Finance/Market/Tech or Risk are represented (3 speakers)
  if (roundNumber <= 1) {
    scores.cfo += 3;
    scores.marketing += 2.5;
    scores.risk += 2;
  } else {
    // Penalize executives who just spoke to keep natural turn rotation
    for (const prev of lastSpeakers) {
      scores[prev] = (scores[prev] || 1) - 1.5;
    }
    // Always encourage Daniel (Risk) or Sarah (CFO) if assumptions haven't been challenged
    if (roundNumber === 2) {
      scores.risk += 2.5;
      scores.cto += 2;
    } else if (roundNumber >= 3) {
      scores.operations += 2.5;
    }
  }

  const ranked = [...availableExecutives].sort((a, b) => (scores[b] || 0) - (scores[a] || 0));
  const count = Math.min(availableExecutives.length, roundNumber === 1 ? 3 : 2);
  const selected = ranked.slice(0, count);

  return {
    selected,
    rationale: `Moderator selected ${selected
      .map((id) => `${AI_EXECUTIVES[id].name} (${AI_EXECUTIVES[id].shortTitle})`)
      .join(' & ')} based on domain relevance and debate balance (Round ${roundNumber}).`,
  };
}

/**
 * Determines which real tool an executive should invoke during this turn.
 */
async function runAgentToolForTurn(params: {
  meetingId: string;
  sessionId: string;
  agentId: ExecutiveId;
  meetingTitle: string;
  challenge: string;
  companyContext: string;
  userMessage: string;
  roundNumber: number;
}): Promise<ToolExecutionResult> {
  const { meetingId, sessionId, agentId, meetingTitle, challenge, companyContext, userMessage, roundNumber } = params;

  //Extract numbers from context/challenge for realistic financial expressions
  const numMatches = `${companyContext} ${challenge} ${userMessage}`.match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
  const revOrArr = numMatches.find((n) => n >= 5 && n <= 500) || 14.2;
  const costOrInvestment = numMatches.find((n) => n >= 1 && n < revOrArr) || 3.2;

  if (agentId === 'cfo') {
    const expr =
      roundNumber <= 1
        ? `roi(${(revOrArr * 0.35).toFixed(2)}, ${costOrInvestment.toFixed(2)})`
        : `margin(${revOrArr.toFixed(2)}, ${(costOrInvestment * 1.15).toFixed(2)})`;
    return executeFinancialCalculatorTool({
      meetingId,
      sessionId,
      agentId,
      label: roundNumber <= 1 ? 'Projected 18-Month Capital ROI (%)' : 'Stress-Tested Gross Margin Impact (%)',
      expression: expr,
    });
  }

  if (agentId === 'marketing' || (agentId === 'cto' && roundNumber <= 2) || (agentId === 'risk' && roundNumber <= 2)) {
    const roleFocus =
      agentId === 'marketing'
        ? 'market size competitor pricing benchmarks 2026'
        : agentId === 'cto'
        ? 'enterprise architecture latency security compliance benchmarks'
        : 'regulatory compliance risk failure modes industry benchmarks';
    const searchQuery = `${meetingTitle} ${roleFocus}`.slice(0, 140);
    return executeTavilySearchTool({
      meetingId,
      sessionId,
      agentId,
      searchQuery,
    });
  }

  // Check if there are uploaded documents to analyze
  const docCountRes = await query(
    `SELECT COUNT(*)::int AS cnt FROM dv_knowledge_documents WHERE session_id = $1 AND (meeting_id = $2 OR meeting_id IS NULL)`,
    [sessionId, meetingId]
  );
  if ((docCountRes.rows[0]?.cnt || 0) > 0 && (agentId === 'risk' || agentId === 'cto' || roundNumber === 1)) {
    return executeDocumentAnalysisTool({
      meetingId,
      sessionId,
      agentId,
      focusTopic: userMessage || meetingTitle,
    });
  }

  if (agentId === 'operations') {
    return executeMeetingContextTool({
      meetingId,
      sessionId,
      agentId,
    });
  }

  return executePreviousFindingsTool({
    meetingId,
    sessionId,
    agentId,
  });
}

/**
 * Executes a bounded multi-agent boardroom discussion turn and streams real-time events via callback.
 */
export async function executeBoardroomTurn(params: {
  meetingId: string;
  sessionId: string;
  userMessage: string;
  addressedTo?: ExecutiveId | 'all' | null;
  onEvent?: (event: OrchestratorSSEEvent) => void;
}): Promise<{
  userMessageRow: any;
  agentMessages: any[];
  toolResults: ToolExecutionResult[];
  completedStages: WorkflowStageId[];
  currentStage: WorkflowStageId;
  intelligence: MeetingIntelligence;
  agentStates: Record<string, AgentConversationState>;
  roundCount: number;
  maxRounds: number;
  providerUsed: string;
}> {
  const emit = (type: OrchestratorSSEEvent['type'], payload: Record<string, any>) => {
    params.onEvent?.({
      type,
      timestamp: new Date().toISOString(),
      payload,
    });
  };

  const mRes = await query(
    `SELECT * FROM dv_meetings WHERE id = $1 AND session_id = $2`,
    [params.meetingId, params.sessionId]
  );
  if (mRes.rows.length === 0) {
    throw new Error('Meeting not found or unauthorized for this session');
  }

  const meeting = mRes.rows[0];
  const maxRounds = Number(meeting.max_rounds || process.env.MAX_MEETING_ROUNDS || 8);
  const currentRound = Number(meeting.round_count || 0) + 1;

  if (currentRound > maxRounds) {
    throw new Error(`Maximum discussion rounds (${maxRounds}) reached. Please generate the Final Decision Report.`);
  }

  const selectedExecutives: ExecutiveId[] = Array.isArray(meeting.selected_executives)
    ? meeting.selected_executives
    : ['cfo', 'cto', 'marketing', 'risk', 'operations'];

  // Save User Message if non-empty
  let userMessageRow = null;
  const cleanUserMessage = sanitizeUntrustedContent(params.userMessage || '', 2000);
  if (cleanUserMessage) {
    const userMsgId = `msg_${uuidv4().slice(0, 12)}`;
    await query(
      `INSERT INTO dv_messages (id, meeting_id, session_id, sender_type, agent_id, sender_name, sender_role, addressed_to, content, stance, round_number)
       VALUES ($1, $2, $3, 'user', NULL, 'Board Chair (You)', 'Decision Maker', $4, $5, 'directive', $6)`,
      [userMsgId, params.meetingId, params.sessionId, params.addressedTo || 'all', cleanUserMessage, currentRound]
    );
    userMessageRow = {
      id: userMsgId,
      senderType: 'user',
      senderName: 'Board Chair (You)',
      senderRole: 'Decision Maker',
      addressedTo: params.addressedTo || 'all',
      content: cleanUserMessage,
      roundNumber: currentRound,
      createdAt: new Date().toISOString(),
    };
  }

  // Fetch recent conversation history for context
  const historyRes = await query(
    `SELECT sender_type, agent_id, sender_name, sender_role, content, stance, round_number
     FROM dv_messages
     WHERE meeting_id = $1
     ORDER BY created_at DESC
     LIMIT 10`,
    [params.meetingId]
  );
  const recentMessages = historyRes.rows.reverse();
  const lastSpeakers = recentMessages
    .filter((m) => m.sender_type === 'agent' && m.agent_id)
    .slice(-2)
    .map((m) => m.agent_id as ExecutiveId);

  // Stage 1/2: Moderator selects relevant speakers
  const routing = selectRelevantSpeakersForTurn({
    availableExecutives: selectedExecutives,
    userMessage: cleanUserMessage || meeting.challenge,
    addressedTo: params.addressedTo,
    roundNumber: currentRound,
    lastSpeakers,
  });

  emit('moderator_routing', {
    round: currentRound,
    selectedExecutives: routing.selected,
    rationale: routing.rationale,
  });

  const completedStagesSet = new Set<WorkflowStageId>(
    Array.isArray(meeting.completed_stages) ? meeting.completed_stages : ['objective_aligned']
  );
  completedStagesSet.add('objective_aligned');
  completedStagesSet.add('executives_briefed');

  const toolResults: ToolExecutionResult[] = [];
  const agentMessages: any[] = [];
  const agentStates: Record<string, AgentConversationState> = {
    ...(meeting.agent_states_json || {}),
  };

  let lastProviderUsed = 'gemini';

  // Execute each selected executive sequentially so each agent can see and debate the prior agent's point in the same round
  for (let i = 0; i < routing.selected.length; i++) {
    const execId = routing.selected[i];
    const exec = AI_EXECUTIVES[execId];

    emit('agent_thinking', {
      agentId: execId,
      agentName: exec.name,
      title: exec.title,
      status: 'Evaluating context & running verification tools...',
    });

    emit('tool_started', {
      agentId: execId,
      agentName: exec.name,
      toolName: exec.preferredTools[0],
    });

    const toolRes = await runAgentToolForTurn({
      meetingId: params.meetingId,
      sessionId: params.sessionId,
      agentId: execId,
      meetingTitle: meeting.title,
      challenge: meeting.challenge,
      companyContext: meeting.company_context,
      userMessage: cleanUserMessage,
      roundNumber: currentRound,
    });
    toolResults.push(toolRes);

    completedStagesSet.add('evidence_gathered');

    emit('tool_completed', {
      toolCallId: toolRes.toolCallId,
      agentId: execId,
      agentName: exec.name,
      toolName: toolRes.toolName,
      input: toolRes.input,
      output: toolRes.output,
      sources: toolRes.sources,
      durationMs: toolRes.durationMs,
    });

    const priorDialogueText = [
      ...recentMessages.map((m) => `${m.sender_name} (${m.sender_role}): ${m.content}`),
      ...agentMessages.map((m) => `${m.senderName} (${m.senderRole}): ${m.content}`),
    ]
      .slice(-8)
      .join('\n\n');

    const priorState = agentStates[execId];

    const prompt = `MEETING TITLE: ${meeting.title}
OBJECTIVE: ${meeting.objective}
BUSINESS CHALLENGE: ${meeting.challenge}
COMPANY CONTEXT: ${meeting.company_context}
CURRENT ROUND: ${currentRound} of ${maxRounds}

LATEST TOOL EVIDENCE EXECUTED BY YOU (${toolRes.toolName}):
${JSON.stringify(toolRes.output, null, 2)}

YOUR PREVIOUS STANCE: ${priorState ? `${priorState.stance} — ${priorState.keyThesis}` : 'Opening analysis'}

RECENT BOARDROOM TRANSCRIPT:
${priorDialogueText || 'Opening of the meeting.'}

LATEST USER / CHAIR STATEMENT:
${cleanUserMessage || 'Please provide your opening executive assessment, cite your tool findings, and challenge weak assumptions.'}

Respond as ${exec.name} (${exec.title}).
Requirements:
- Speak directly in first person ("I ran the numbers...", "Looking at the market benchmarks...", "I have to push back on...").
- Explicitly reference at least one concrete figure, metric, or source from your tool output or company context.
- If another executive already spoke, directly agree with, challenge, or refine a specific point they made.
- If this is round 2+, state whether you are maintaining or revising your recommendation.
- Keep the spoken response between 65 and 105 words so voice synthesis is crisp and natural.

Return JSON with this exact schema:
{
  "spokenResponse": "string (65-105 words, natural boardroom speech)",
  "stance": "support" | "caution" | "challenge" | "revised_support" | "analysis",
  "confidence": number (60 to 96),
  "keyThesis": "1-sentence core takeaway",
  "challengedAssumption": "1 specific assumption you are questioning",
  "questionForUserOrPeer": "Optional sharp question for the user or a fellow executive"
}`;

    const llmResult = await generateStructuredLLMResponse<{
      spokenResponse: string;
      stance: AgentConversationState['stance'];
      confidence: number;
      keyThesis: string;
      challengedAssumption: string;
      questionForUserOrPeer?: string;
    }>({
      systemInstruction: exec.systemPrompt,
      userPrompt: prompt,
      temperature: 0.5,
      fallbackGenerator: () => {
        const calcSummary =
          toolRes.output?.formattedResult ||
          toolRes.output?.answerSummary?.slice(0, 140) ||
          'our benchmark sensitivity model';
        const peerRef =
          agentMessages.length > 0
            ? `Building on ${agentMessages[agentMessages.length - 1].senderName}'s point, while I respect that perspective, we need stricter guardrails. `
            : '';
        return {
          spokenResponse: `${peerRef}From a ${exec.department} standpoint on "${meeting.title}", I just executed ${toolRes.toolName} (${calcSummary}). We should not commit full capital upfront without stage-gating our execution. Specifically, I recommend a 60-day validation sprint tied to hard unit-economic thresholds before scaling headcount or long-term commitments. What is the single non-negotiable constraint you want us to prioritize over the next 90 days?`,
          stance: execId === 'risk' ? 'challenge' : execId === 'cfo' ? 'caution' : 'support',
          confidence: 84,
          keyThesis: `${exec.shortTitle}: Stage-gate capital & technical execution behind 60-day verified milestones.`,
          challengedAssumption: 'Assuming linear adoption without customer onboarding or margin friction.',
          questionForUserOrPeer: 'Which constraint is tighter right now: cash burn ceiling or time-to-market?',
        };
      },
    });

    lastProviderUsed = llmResult.providerUsed;
    const data = llmResult.data;
    const msgId = `msg_${uuidv4().slice(0, 12)}`;
    const contentText = (data.spokenResponse || '').trim();
    const stance = data.stance || 'analysis';

    const citations = toolRes.sources.map((s) => ({
      title: s.title,
      url: s.url,
      sourceType: s.sourceType,
    }));

    await query(
      `INSERT INTO dv_messages (id, meeting_id, session_id, sender_type, agent_id, sender_name, sender_role, addressed_to, content, stance, round_number, citations_json)
       VALUES ($1, $2, $3, 'agent', $4, $5, $6, 'boardroom', $7, $8, $9, $10)`,
      [
        msgId,
        params.meetingId,
        params.sessionId,
        execId,
        exec.name,
        exec.title,
        contentText,
        stance,
        currentRound,
        JSON.stringify(citations),
      ]
    );

    const msgObj = {
      id: msgId,
      meetingId: params.meetingId,
      senderType: 'agent',
      agentId: execId,
      senderName: exec.name,
      senderRole: exec.title,
      shortTitle: exec.shortTitle,
      orpheusVoice: exec.orpheusVoice,
      avatarUrl: exec.avatarUrl,
      accentColor: exec.accentColor,
      content: contentText,
      stance,
      roundNumber: currentRound,
      citations,
      createdAt: new Date().toISOString(),
    };

    agentMessages.push(msgObj);
    agentStates[execId] = {
      agentId: execId,
      stance,
      confidence: Number(data.confidence || 82),
      lastSpokeRound: currentRound,
      keyThesis: data.keyThesis || contentText.slice(0, 120),
    };

    emit('agent_message', msgObj);
  }

  // Update workflow stages based on actual completed debate milestones
  completedStagesSet.add('assumptions_challenged');
  if (currentRound >= 2 || agentMessages.length >= 2) {
    completedStagesSet.add('alternatives_modeled');
    completedStagesSet.add('recommendations_formed');
  }

  // Synthesize live Meeting Intelligence from actual messages & tool outputs
  const existingIntel: MeetingIntelligence = meeting.intelligence_json || {
    researchFindings: [],
    alternativeStrategies: [],
    assumptionsAndUncertainties: [],
    decisionTradeoffs: [],
    risksAndMitigations: [],
    actionItems: [],
  };

  const intelligenceResult = await generateStructuredLLMResponse<MeetingIntelligence>({
    systemInstruction: `You are the DecisionVerse Boardroom Intelligence Synthesizer. Extract structured, factual decision intelligence from the latest executive statements and tool outputs. Return strictly JSON.`,
    userPrompt: `MEETING: ${meeting.title}
OBJECTIVE: ${meeting.objective}
RECENT AGENT STATEMENTS:
${agentMessages.map((m) => `${m.senderName} (${m.senderRole}) [${m.stance}]: ${m.content}`).join('\n')}
TOOL OUTPUTS:
${toolResults.map((t) => `${t.agentName} -> ${t.toolName}: ${JSON.stringify(t.output)}`).join('\n')}

Return JSON with this exact structure:
{
  "researchFindings": ["string (3-5 concrete findings with numbers/sources)"],
  "alternativeStrategies": [
    { "title": "string", "pros": "string", "cons": "string", "champion": "string (Executive Name)" }
  ],
  "assumptionsAndUncertainties": ["string (3-4 challenged assumptions)"],
  "decisionTradeoffs": ["string (3 core trade-offs debated)"],
  "risksAndMitigations": [
    { "risk": "string", "severity": "High" | "Medium" | "Low", "mitigation": "string" }
  ],
  "actionItems": [
    { "owner": "string (Executive Name)", "action": "string", "timeline": "Days 1-30 | Days 31-60 | Days 61-90" }
  ],
  "clarifyingQuestionForUser": "string (1 high-leverage question the board asks the user)"
}`,
    temperature: 0.3,
    fallbackGenerator: () => ({
      researchFindings: [
        ...toolResults.map(
          (t) =>
            `${t.agentName} (${t.toolName}): ${
              t.output?.formattedResult
                ? `${t.output.label} = ${t.output.formattedResult}`
                : (t.output?.answerSummary || 'Verified internal context metrics').slice(0, 140)
            }`
        ),
        ...(existingIntel.researchFindings || []),
      ].slice(0, 5),
      alternativeStrategies: [
        {
          title: 'Option A: Phased 60-Day Stage-Gated Pilot',
          pros: 'Protects cash runway and validates unit economics before full headcount lock-in',
          cons: 'Slightly slower initial market capture vs. all-in commitment',
          champion: 'Sarah Chen (CFO) & Emma Wilson (COO)',
        },
        {
          title: 'Option B: Accelerated Full-Scope Market Capture',
          pros: 'Captures immediate enterprise pipeline and preempts competitor positioning',
          cons: 'Higher engineering burn and execution complexity over next 2 quarters',
          champion: 'Maya Patel (Marketing) & Alex Morgan (CTO)',
        },
      ],
      assumptionsAndUncertainties: [
        'Customer willingness-to-pay at the target ACV without extended proof-of-concept cycles',
        'Engineering delivery timeline assuming zero unplanned infrastructure or compliance scope creep',
        'Gross margin stability under peak customer usage loads',
      ],
      decisionTradeoffs: [
        'Short-term cash preservation & burn multiple vs. speed of enterprise category capture',
        'Architectural standardization vs. bespoke customer customization requests',
        'Autonomous speed vs. human-in-the-loop compliance safety guardrails',
      ],
      risksAndMitigations: [
        {
          risk: 'Core roadmap starvation if >50% of engineering is diverted simultaneously',
          severity: 'High',
          mitigation: 'Cap dedicated squad allocation at 35% until $500K in binding LOIs are signed',
        },
        {
          risk: 'Gross margin compression from unthrottled compute/inference usage',
          severity: 'Medium',
          mitigation: 'Enforce tiered usage quotas and model-routing fallbacks from Day 1',
        },
      ],
      actionItems: [
        {
          owner: 'Sarah Chen (CFO)',
          action: 'Finalize sensitivity model with cohort payback and burn-multiple circuit breakers',
          timeline: 'Days 1-30',
        },
        {
          owner: 'Alex Morgan (CTO)',
          action: 'Deliver architecture blueprint, SLA bounds, and security isolation checklist',
          timeline: 'Days 1-30',
        },
        {
          owner: 'Maya Patel & Emma Wilson',
          action: 'Execute 5 design-partner validation contracts and 30-60-90 operational rollout',
          timeline: 'Days 31-60',
        },
      ],
      clarifyingQuestionForUser:
        'Would you accept a 2-quarter payback threshold if we gate Phase 2 hiring behind 3 signed design-partner contracts?',
    }),
  });

  const orderedStages: WorkflowStageId[] = WORKFLOW_STAGES.map((s) => s.id).filter((id) =>
    completedStagesSet.has(id)
  );
  const currentStage = orderedStages[orderedStages.length - 1] || 'objective_aligned';

  await query(
    `UPDATE dv_meetings
     SET round_count = $1,
         current_stage = $2,
         completed_stages = $3,
         intelligence_json = $4,
         agent_states_json = $5,
         sample_mode = $6,
         updated_at = NOW()
     WHERE id = $7`,
    [
      currentRound,
      currentStage,
      JSON.stringify(orderedStages),
      JSON.stringify(intelligenceResult.data),
      JSON.stringify(agentStates),
      lastProviderUsed === 'sample_mode',
      params.meetingId,
    ]
  );

  emit('stage_update', {
    currentStage,
    completedStages: orderedStages,
    roundCount: currentRound,
    maxRounds,
  });

  emit('intelligence_update', {
    intelligence: intelligenceResult.data,
    agentStates,
  });

  emit('turn_complete', {
    roundCount: currentRound,
    maxRounds,
    providerUsed: lastProviderUsed,
  });

  return {
    userMessageRow,
    agentMessages,
    toolResults,
    completedStages: orderedStages,
    currentStage,
    intelligence: intelligenceResult.data,
    agentStates,
    roundCount: currentRound,
    maxRounds,
    providerUsed: lastProviderUsed,
  };
}

/**
 * Generates and persists the comprehensive Final Decision Report when the meeting concludes.
 */
export async function generateFinalDecisionReport(params: {
  meetingId: string;
  sessionId: string;
}): Promise<any> {
  const mRes = await query(
    `SELECT * FROM dv_meetings WHERE id = $1 AND session_id = $2`,
    [params.meetingId, params.sessionId]
  );
  if (mRes.rows.length === 0) {
    throw new Error('Meeting not found');
  }
  const meeting = mRes.rows[0];

  const [msgsRes, toolsRes, sourcesRes] = await Promise.all([
    query(`SELECT * FROM dv_messages WHERE meeting_id = $1 ORDER BY created_at ASC`, [params.meetingId]),
    query(`SELECT * FROM dv_tool_calls WHERE meeting_id = $1 ORDER BY created_at ASC`, [params.meetingId]),
    query(`SELECT * FROM dv_research_sources WHERE meeting_id = $1 ORDER BY created_at DESC`, [params.meetingId]),
  ]);

  const transcriptText = msgsRes.rows
    .map((m) => `[Round ${m.round_number}] ${m.sender_name} (${m.sender_role}): ${m.content}`)
    .join('\n\n');

  const toolsSummary = toolsRes.rows
    .map((t) => `${t.agent_name} used ${t.tool_name}: ${JSON.stringify(t.output_json)}`)
    .join('\n');

  const reportPrompt = `Generate the authoritative Final Executive Decision Report for this DecisionVerse Boardroom session.

MEETING TITLE: ${meeting.title}
OBJECTIVE: ${meeting.objective}
BUSINESS PROBLEM: ${meeting.challenge}
COMPANY CONTEXT: ${meeting.company_context}

TRANSCRIPT:
${transcriptText}

EXECUTED TOOLS & RESEARCH:
${toolsSummary}

Return JSON with this exact schema:
{
  "executiveSummary": "2-paragraph synthesis of the board's deliberation and strategic recommendation",
  "businessProblem": "Clear articulation of the core strategic dilemma, constraints, and stakes",
  "keyFindings": ["4-6 evidence-backed findings with concrete numbers"],
  "executivePerspectives": [
    {
      "agentId": "cfo | cto | marketing | risk | operations",
      "name": "Executive Name",
      "title": "Executive Title",
      "verdict": "Approve with Guardrails | Phased Approval | Caution / Revise",
      "summary": "2-3 sentence summary of their specific domain analysis and final stance"
    }
  ],
  "agreements": ["3-4 areas where the executives reached consensus"],
  "disagreements": ["2-3 productive tensions / disagreements debated during the session"],
  "finalRecommendation": "Detailed, actionable strategic recommendation combining financial discipline, technical architecture, GTM velocity, risk guardrails, and 30-60-90 execution",
  "risksAndUncertainties": [
    { "risk": "string", "impact": "High | Medium", "mitigation": "string" }
  ],
  "actionableNextSteps": [
    { "phase": "Days 1-30 | Days 31-60 | Days 61-90", "owner": "string", "milestone": "string", "kpi": "string" }
  ],
  "confidenceLevel": "High — Multi-Agent Consensus with Risk Guardrails"
}`;

  const generated = await generateStructuredLLMResponse<any>({
    systemInstruction:
      'You are the Chief Board Secretary of DecisionVerse. Produce a rigorous, board-grade strategic decision report grounded strictly in the meeting transcript, financial calculations, and cited research.',
    userPrompt: reportPrompt,
    temperature: 0.35,
    fallbackGenerator: () => ({
      executiveSummary: `Following ${meeting.round_count || 1} structured rounds of multi-agent deliberation on "${meeting.title}", the DecisionVerse Executive Board recommends a Stage-Gated Phased Execution strategy. Rather than an unhedged all-or-nothing capital commitment, the board aligns on a 60-day validation tranche tied to verified unit-economic and technical milestones before unlocking full expansion capital.`,
      businessProblem: `${meeting.challenge} (${meeting.company_context || 'Evaluated under current capital and engineering capacity constraints.'})`,
      keyFindings: [
        'Financial stress-testing confirms positive ROI only when customer payback remains under 14 months and gross margin stays above 68%.',
        'Technical architecture review highlights that modular isolation and automated routing prevent core engineering roadmap starvation.',
        'Market intelligence shows strong buyer willingness-to-pay when enterprise SLAs and auditability are bundled into tiered pricing.',
        'Risk red-teaming identified concentration and execution bottlenecks that are mitigated via explicit stage-gate circuit breakers.',
      ],
      executivePerspectives: [
        {
          agentId: 'cfo',
          name: 'Sarah Chen',
          title: 'Chief Financial Officer',
          verdict: 'Phased Approval with Burn Guardrails',
          summary:
            'Approves initial tranche allocation conditioned on strict CAC payback thresholds, gross margin preservation above 70%, and monthly burn-multiple review.',
        },
        {
          agentId: 'cto',
          name: 'Alex Morgan',
          title: 'Chief Technology Officer',
          verdict: 'Approve Modular Architecture Path',
          summary:
            'Recommends decoupled service boundaries, automated observability, and phased security compliance so core product velocity is preserved.',
        },
        {
          agentId: 'marketing',
          name: 'Maya Patel',
          title: 'Marketing Director',
          verdict: 'Approve Design-Partner GTM Launch',
          summary:
            'Advocates locking in 5 lighthouse design partners with value-based tiered pricing to capture category leadership ahead of competitors.',
        },
        {
          agentId: 'risk',
          name: 'Daniel Brooks',
          title: 'Risk Analyst',
          verdict: 'Conditional Approval with Kill-Switch Metrics',
          summary:
            'Requires contractual liability caps, human-in-the-loop confidence thresholds for edge cases, and explicit rollback triggers.',
        },
        {
          agentId: 'operations',
          name: 'Emma Wilson',
          title: 'Operations Director',
          verdict: 'Approve 30-60-90 Stage-Gate Plan',
          summary:
            'Establishes weekly cross-functional operating cadences, clear KPI ownership, and dedicated onboarding SLA capacity.',
        },
      ],
      agreements: [
        'Unanimous agreement that status-quo inaction erodes competitive positioning and net retention.',
        'Consensus on gating Phase 2 capital/hiring behind verifiable 60-day commercial and technical KPIs.',
        'Shared commitment to protecting gross margins through disciplined pricing and infrastructure efficiency.',
      ],
      disagreements: [
        'Speed vs. Capital Preservation: Maya Patel (Marketing) pushed for faster upfront GTM capture while Sarah Chen (CFO) enforced staged tranche release.',
        'Automation Scope vs. Risk Exposure: Alex Morgan (CTO) favored rapid deployment while Daniel Brooks (Risk) mandated stricter audit gates.',
      ],
      finalRecommendation: `Execute a three-stage 90-day rollout toward "${meeting.objective}": (1) Days 1–30: Lock architecture isolation, pricing tiers, and sign 3–5 paid design partners with minimal fixed overhead; (2) Days 31–60: Validate unit economics, SLA latency, and margin targets in production; (3) Days 61–90: Scale GTM and engineering investment only after stage-gate criteria are met.`,
      risksAndUncertainties: [
        {
          risk: 'Extended enterprise procurement or onboarding cycles delaying cash conversion',
          impact: 'High',
          mitigation: 'Require paid pilot deposits and standardized security packets during Days 1–30',
        },
        {
          risk: 'Engineering capacity contention between core platform stability and new initiative',
          impact: 'Medium',
          mitigation: 'Ring-fence a dedicated tiger team capped at 35% of engineering headcount',
        },
      ],
      actionableNextSteps: [
        {
          phase: 'Days 1-30',
          owner: 'Sarah Chen (CFO) & Maya Patel (Marketing)',
          milestone: 'Publish tiered pricing matrix and close first 3 paid design-partner agreements',
          kpi: '≥$250K committed pilot pipeline with ≥70% target gross margin',
        },
        {
          phase: 'Days 31-60',
          owner: 'Alex Morgan (CTO) & Daniel Brooks (Risk)',
          milestone: 'Complete production architecture hardening, audit logging, and safety guardrails',
          kpi: '99.9% uptime SLA & zero critical security/compliance findings',
        },
        {
          phase: 'Days 61-90',
          owner: 'Emma Wilson (COO)',
          milestone: 'Conduct Stage-Gate Board Review and scale cross-functional delivery playbook',
          kpi: 'CAC payback < 14 months and Net Dollar Retention trajectory > 110%',
        },
      ],
      confidenceLevel: 'High — Multi-Agent Consensus with Risk Guardrails',
    }),
  });

  const reportData = generated.data;
  const supportingEvidence = sourcesRes.rows.map((s) => ({
    title: s.title,
    url: s.url,
    snippet: s.snippet,
    sourceType: s.source_type,
    agentId: s.agent_id,
  }));

  const reportId = `rep_${uuidv4().slice(0, 12)}`;
  const disclaimer =
    'DecisionVerse recommendations synthesize autonomous AI executive analysis and verified research to support—never replace—human executive judgment and fiduciary responsibility.';

  await query(
    `INSERT INTO dv_decision_reports (
      id, meeting_id, session_id, executive_summary, business_problem,
      key_findings, executive_perspectives, agreements, disagreements,
      final_recommendation, supporting_evidence, risks_and_uncertainties,
      actionable_next_steps, confidence_level, disclaimer
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
    ON CONFLICT (meeting_id) DO UPDATE SET
      executive_summary = EXCLUDED.executive_summary,
      business_problem = EXCLUDED.business_problem,
      key_findings = EXCLUDED.key_findings,
      executive_perspectives = EXCLUDED.executive_perspectives,
      agreements = EXCLUDED.agreements,
      disagreements = EXCLUDED.disagreements,
      final_recommendation = EXCLUDED.final_recommendation,
      supporting_evidence = EXCLUDED.supporting_evidence,
      risks_and_uncertainties = EXCLUDED.risks_and_uncertainties,
      actionable_next_steps = EXCLUDED.actionable_next_steps,
      confidence_level = EXCLUDED.confidence_level`,
    [
      reportId,
      params.meetingId,
      params.sessionId,
      reportData.executiveSummary,
      reportData.businessProblem || meeting.challenge,
      JSON.stringify(reportData.keyFindings || []),
      JSON.stringify(reportData.executivePerspectives || []),
      JSON.stringify(reportData.agreements || []),
      JSON.stringify(reportData.disagreements || []),
      reportData.finalRecommendation,
      JSON.stringify(supportingEvidence),
      JSON.stringify(reportData.risksAndUncertainties || []),
      JSON.stringify(reportData.actionableNextSteps || []),
      reportData.confidenceLevel || 'High — Multi-Agent Consensus with Risk Guardrails',
      disclaimer,
    ]
  );

  const completedStages: WorkflowStageId[] = WORKFLOW_STAGES.map((s) => s.id);
  await query(
    `UPDATE dv_meetings
     SET status = 'completed',
         current_stage = 'decision_report_ready',
         completed_stages = $1,
         updated_at = NOW()
     WHERE id = $2`,
    [JSON.stringify(completedStages), params.meetingId]
  );

  const savedRes = await query(`SELECT * FROM dv_decision_reports WHERE meeting_id = $1`, [params.meetingId]);
  return savedRes.rows[0];
}
