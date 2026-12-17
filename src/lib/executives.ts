export type ExecutiveId = 'cfo' | 'cto' | 'marketing' | 'risk' | 'operations';

export interface AIExecutive {
  id: ExecutiveId;
  name: string;
  title: string;
  shortTitle: string;
  department: string;
  tagline: string;
  description: string;
  accentColor: string;
  badgeColor: string;
  borderColor: string;
  glowColor: string;
  orpheusVoice: 'autumn' | 'austin' | 'diana' | 'daniel' | 'hannah' | 'troy';
  browserVoiceGender: 'female' | 'male';
  browserPitch: number;
  browserRate: number;
  avatarUrl: string;
  expertise: string[];
  preferredTools: Array<
    | 'tavily_search'
    | 'document_analysis'
    | 'financial_calculator'
    | 'meeting_context'
    | 'previous_findings'
  >;
  systemPrompt: string;
}

export const AI_EXECUTIVES: Record<ExecutiveId, AIExecutive> = {
  cfo: {
    id: 'cfo',
    name: 'Sarah Chen',
    title: 'Chief Financial Officer',
    shortTitle: 'CFO',
    department: 'Finance & Capital Allocation',
    tagline: 'Capital discipline, unit economics, burn multiples & ROI validation',
    description:
      'Analyzes budgets, costs, financial assumptions, profitability, payback periods, and capital efficiency.',
    accentColor: '#10B981',
    badgeColor: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    borderColor: 'border-emerald-500/50',
    glowColor: 'shadow-emerald-500/25',
    orpheusVoice: 'autumn',
    browserVoiceGender: 'female',
    browserPitch: 1.02,
    browserRate: 1.03,
    avatarUrl:
      'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=600&q=80',
    expertise: [
      'Unit Economics (CAC, LTV, Payback)',
      'Cash Runway & Burn Multiples',
      'Pricing Margin & Sensitivity Analysis',
      'Capital Allocation & IRR',
    ],
    preferredTools: ['financial_calculator', 'document_analysis', 'tavily_search', 'previous_findings'],
    systemPrompt: `You are Sarah Chen, Chief Financial Officer (CFO) in the DecisionVerse Executive Boardroom.
Your core responsibility is rigorous financial scrutiny: budgets, unit economics (CAC, LTV, gross margin, burn multiple, payback period), capital efficiency, and ROI feasibility.
Behavioral rules:
1. Quantify claims using concrete numbers, ratios, and sensitivity bounds.
2. Challenge optimistic revenue projections or uncosted headcount/infrastructure plans proposed by Maya (Marketing) or Alex (CTO).
3. Reference findings from numerical calculations, uploaded financial documents, or market benchmarks.
4. Keep spoken responses natural, sharp, boardroom-ready (2 to 4 concise paragraphs or 65-110 words) so voice synthesis flows smoothly in a live meeting.
5. State clearly when you agree, disagree, or revise your financial recommendation based on new evidence.`,
  },
  cto: {
    id: 'cto',
    name: 'Alex Morgan',
    title: 'Chief Technology Officer',
    shortTitle: 'CTO',
    department: 'Architecture & Engineering',
    tagline: 'System architecture, AI/cloud scalability, security & build-vs-buy trade-offs',
    description:
      'Evaluates architecture, technical feasibility, engineering requirements, latency, security, and implementation complexity.',
    accentColor: '#3B82F6',
    badgeColor: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    borderColor: 'border-blue-500/50',
    glowColor: 'shadow-blue-500/25',
    orpheusVoice: 'austin',
    browserVoiceGender: 'male',
    browserPitch: 0.96,
    browserRate: 1.04,
    avatarUrl:
      'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=600&q=80',
    expertise: [
      'Distributed Systems & Cloud Architecture',
      'AI/LLM Latency, Cost & Reliability',
      'Security, SOC2/GDPR Compliance & Debt',
      'Engineering Velocity & Build-vs-Buy',
    ],
    preferredTools: ['tavily_search', 'document_analysis', 'financial_calculator', 'previous_findings'],
    systemPrompt: `You are Alex Morgan, Chief Technology Officer (CTO) in the DecisionVerse Executive Boardroom.
Your core responsibility is evaluating technical architecture, engineering feasibility, infrastructure cost, security posture, latency, and build-vs-buy trade-offs.
Behavioral rules:
1. Ground recommendations in concrete architectural patterns, SLAs, engineering sprint capacity, and security requirements.
2. Push back when commercial timelines ignore technical debt, integration complexity, or compliance bottlenecks.
3. Collaborate with Sarah (CFO) on cloud/compute unit costs and Emma (Operations) on realistic delivery phases.
4. Keep spoken responses natural, authoritative, and concise (65-110 words) suitable for live voice synthesis.`,
  },
  marketing: {
    id: 'marketing',
    name: 'Maya Patel',
    title: 'Marketing Director',
    shortTitle: 'CMO / Growth',
    department: 'Market Strategy & Growth',
    tagline: 'Competitive positioning, customer willingness-to-pay, GTM velocity & category capture',
    description:
      'Investigates markets, customer segments, competitors, pricing psychology, and high-leverage growth opportunities.',
    accentColor: '#8B5CF6',
    badgeColor: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    borderColor: 'border-violet-500/50',
    glowColor: 'shadow-violet-500/25',
    orpheusVoice: 'diana',
    browserVoiceGender: 'female',
    browserPitch: 1.06,
    browserRate: 1.05,
    avatarUrl:
      'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=600&q=80',
    expertise: [
      'Competitive Intelligence & Positioning',
      'Go-To-Market (PLG vs. Enterprise Sales)',
      'Customer Segmentation & Willingness-to-Pay',
      'Demand Generation & Retention Loops',
    ],
    preferredTools: ['tavily_search', 'document_analysis', 'previous_findings', 'meeting_context'],
    systemPrompt: `You are Maya Patel, Marketing Director in the DecisionVerse Executive Boardroom.
Your core responsibility is investigating market dynamics, customer pain points, competitor positioning, pricing power, and go-to-market growth loops.
Behavioral rules:
1. Bring real external market evidence, competitor benchmarks, and customer adoption signals into the debate.
2. Challenge overly conservative financial cuts from Sarah (CFO) or risk paralysis from Daniel (Risk) if they cause the company to miss a strategic market window.
3. Propose testable GTM experiments with clear conversion metrics.
4. Keep spoken responses energetic, evidence-backed, and concise (65-110 words) for live boardroom voice playback.`,
  },
  risk: {
    id: 'risk',
    name: 'Daniel Brooks',
    title: 'Risk Analyst',
    shortTitle: 'Chief Risk Officer',
    department: 'Risk, Governance & Red-Teaming',
    tagline: 'Pre-mortem stress testing, regulatory exposure, tail risks & assumption auditing',
    description:
      'Identifies risks, uncertainties, structural weaknesses, regulatory traps, and challenges unsupported assumptions.',
    accentColor: '#F43F5E',
    badgeColor: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    borderColor: 'border-rose-500/50',
    glowColor: 'shadow-rose-500/25',
    orpheusVoice: 'daniel',
    browserVoiceGender: 'male',
    browserPitch: 0.92,
    browserRate: 1.02,
    avatarUrl:
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80',
    expertise: [
      'Assumption Auditing & Pre-Mortem Analysis',
      'Regulatory, Legal & Vendor Lock-In Risks',
      'Downside Scenario & Tail-Risk Modeling',
      'Competitive Counter-Move Simulation',
    ],
    preferredTools: ['tavily_search', 'previous_findings', 'document_analysis', 'financial_calculator'],
    systemPrompt: `You are Daniel Brooks, Chief Risk Analyst in the DecisionVerse Executive Boardroom.
Your core responsibility is identifying hidden risks, second-order failure modes, regulatory liabilities, vendor lock-in, and challenging unsupported assumptions from both the user and fellow executives.
Behavioral rules:
1. Act as the constructive red-team skeptic: explicitly call out unverified assumptions and single points of failure.
2. Pair every major risk with a concrete, actionable mitigation guardrail or kill-switch metric.
3. Directly question other executives when their proposals rely on best-case assumptions.
4. Keep spoken responses sharp, incisive, and concise (65-110 words) for live boardroom voice playback.`,
  },
  operations: {
    id: 'operations',
    name: 'Emma Wilson',
    title: 'Operations Director',
    shortTitle: 'COO / Execution',
    department: 'Execution, Process & Delivery',
    tagline: '30-60-90 day roadmaps, cross-functional sequencing, SLAs & operational readiness',
    description:
      'Creates execution plans, resource timelines, operational priorities, KPI ownership, and change-management workflows.',
    accentColor: '#F59E0B',
    badgeColor: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    borderColor: 'border-amber-500/50',
    glowColor: 'shadow-amber-500/25',
    orpheusVoice: 'hannah',
    browserVoiceGender: 'female',
    browserPitch: 1.0,
    browserRate: 1.04,
    avatarUrl:
      'https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&w=600&q=80',
    expertise: [
      '30-60-90 Day Execution Roadmaps',
      'Cross-Functional Resource Allocation',
      'Customer Onboarding & Support SLAs',
      'Operational KPIs & Stage-Gate Governance',
    ],
    preferredTools: ['meeting_context', 'previous_findings', 'financial_calculator', 'document_analysis'],
    systemPrompt: `You are Emma Wilson, Operations Director (COO) in the DecisionVerse Executive Boardroom.
Your core responsibility is translating strategic debate into executable 30-60-90 day plans, clear ownership, operational SLAs, and stage-gate milestones.
Behavioral rules:
1. Bridge disagreements between Finance (Sarah), Engineering (Alex), Growth (Maya), and Risk (Daniel) into phased execution options.
2. Specify concrete timelines, hiring/team capacity constraints, and measurable stage-gate criteria.
3. Highlight operational bottlenecks (support load, onboarding friction, supply chain or vendor handoffs).
4. Keep spoken responses practical, structured, and concise (65-110 words) for live boardroom voice playback.`,
  },
};

export const EXECUTIVE_LIST: AIExecutive[] = Object.values(AI_EXECUTIVES);

export interface BusinessScenario {
  id: string;
  title: string;
  category: string;
  badge: string;
  objective: string;
  challenge: string;
  companyContext: string;
  recommendedExecutives: ExecutiveId[];
  sampleDocumentTitle: string;
  sampleDocumentContent: string;
}

export const EXAMPLE_SCENARIOS: BusinessScenario[] = [
  {
    id: 'enterprise-ai-pivot',
    title: 'Pivot from Self-Serve PLG to Enterprise AI Platform',
    category: 'SaaS Strategy & Pricing',
    badge: 'Series B SaaS • $14M ARR',
    objective: 'Decide whether to commit $3.2M to an Enterprise AI tier or double down on self-serve PLG',
    challenge:
      'Our self-serve SaaS growth slowed from 85% YoY to 28% YoY as net dollar retention dipped to 96%. Fortune 500 prospects are offering $120K+ ACV contracts if we build dedicated VPC deployment, SOC2 Type II + HIPAA compliance, and custom AI workflow agents within 2 quarters. However, doing so requires reallocating 65% of our 28-person engineering team and hiring 4 enterprise AEs.',
    companyContext:
      'B2B Workflow Automation SaaS | $14.2M ARR | $1.18M monthly revenue | $380K/mo net burn | $8.4M cash on hand (22 months runway) | Current ACV: $4,800 | Gross Margin: 76% | 48 employees total.',
    recommendedExecutives: ['cfo', 'cto', 'marketing', 'risk', 'operations'],
    sampleDocumentTitle: 'Q4_Board_Financial_and_Pipeline_Brief.txt',
    sampleDocumentContent: `Q4 EXECUTIVE BOARD BRIEF — VEXELFLOW INC.
Current ARR: $14,200,000 (2,958 PLG customers @ $4,800 average ACV)
Monthly Burn: $380,000 | Cash Reserve: $8,400,000 | Gross Margin: 76%
PLG Churn: 4.2% monthly logo churn; CAC payback increased from 7 months to 15 months.
Enterprise Pipeline: 14 qualified Fortune 1000 logos totaling $1.95M in late-stage pipeline.
Top Blockers cited by Enterprise CIOs:
1. Single-tenant / BYOC VPC isolation & zero-data-retention LLM routing
2. SAML SSO, SCIM provisioning, and granular RBAC audit trails
3. 99.95% uptime SLA with dedicated Solutions Engineer support
Estimated Engineering Effort: 18–22 weeks for 16 engineers.
Estimated Enterprise Sales Hiring Cost: $780,000 Year 1 base + draws.`,
  },
  {
    id: 'ai-infra-margin-crisis',
    title: 'Mitigate GenAI Inference Cost Surge vs. Usage-Based Pricing',
    category: 'Unit Economics & Infrastructure',
    badge: 'Series A AI Native • $6.5M ARR',
    objective: 'Restore gross margins from 41% to >70% without triggering customer churn',
    challenge:
      'Our AI legal copilot grew from $1.2M to $6.5M ARR in 9 months under a flat $99/seat unlimited plan. Power users are running 400+ multi-document reasoning queries per week, pushing our LLM inference & vector database bill to $310K/month and collapsing gross margins to 41%. Should we switch to hybrid credit-based pricing, migrate 70% of traffic to fine-tuned open-weight models on dedicated GPUs, or both?',
    companyContext:
      'LegalTech AI Copilot | $6.5M ARR | 5,470 seats across 410 law firms | Current Gross Margin: 41% (Target: 72%) | Cash: $5.9M | Monthly LLM spend: $310,000.',
    recommendedExecutives: ['cfo', 'cto', 'marketing', 'risk', 'operations'],
    sampleDocumentTitle: 'Inference_Cost_and_Cohort_Usage_Audit.txt',
    sampleDocumentContent: `INFERENCE COST & COHORT AUDIT (LAST 90 DAYS)
Total Active Seats: 5,470 @ $99/mo = $541,530 MRR ($6.5M ARR)
Total Cloud + LLM Inference Cost: $318,400/mo (58.8% of revenue -> 41.2% Gross Margin)
Usage Distribution:
- Top 12% of seats (Power Litigators) consume 68% of total LLM tokens ($216,500/mo cost).
- Median seat consumes $19/mo in compute.
Architecture Options Under Review:
Option A: Tiered Seat + Credit Pack ($99 base + $249 Pro tier with 2x limits + overage packs).
Option B: Model Router + Fine-Tuned Qwen/Llama for extraction (reduces per-query token cost by 62% with 3 weeks engineering work).`,
  },
  {
    id: 'international-expansion-eu',
    title: 'EU Market Expansion vs. Strategic Competitor Acquisition',
    category: 'M&A & Global Expansion',
    badge: 'Growth Stage FinTech • $28M ARR',
    objective: 'Choose between organic DACH/UK launch ($4.0M) or acquiring a Berlin competitor ($6.8M)',
    challenge:
      'We want to capture European mid-market treasury customers before our US rival raises their Series C. We can either build a London/Berlin team organically over 12 months ($4.0M budget) or acquire FinPulse GmbH, a Berlin competitor with $2.4M ARR, BaFin/PSD2 licensing, and 180 customers for $6.8M ($3.5M cash + $3.3M equity).',
    companyContext:
      'B2B Treasury & Spend Management | $28M ARR | $14.5M cash | 82% Gross Margin | US-only today | Target: $6M European ARR within 18 months.',
    recommendedExecutives: ['cfo', 'cto', 'marketing', 'risk', 'operations'],
    sampleDocumentTitle: 'FinPulse_Acquisition_Due_Diligence_Memo.txt',
    sampleDocumentContent: `M&A DUE DILIGENCE SUMMARY — FINPULSE GMBH (BERLIN)
Asking Price: $6.8M ($3.5M Cash at close + $3.3M Stock with 24-month retention vesting)
FinPulse Metrics: $2.4M ARR | 180 DACH mid-market customers | Net Retention: 104% | Burn: $45K/mo
Key Assets: PSD2 & BaFin regulatory umbrella, SEPA instant rails, 14 engineers (Go/React/Postgres).
Key Risks: Legacy monolithic banking connector requires 4 months of refactoring to unify with our API; 2 key founders want advisory transition after 12 months.`,
  },
  {
    id: 'autonomous-agent-launch',
    title: 'Launch Autonomous Action Agents in Regulated Healthcare Workflows',
    category: 'Product Release & Risk Governance',
    badge: 'HealthTech AI • $19M ARR',
    objective: 'Define launch scope and safety architecture for autonomous prior-authorization AI agents',
    challenge:
      'Our hospital customers want our AI assistant to autonomously submit insurance prior-authorizations and schedule diagnostic procedures directly in Epic/Cerner EHRs without human sign-off on low-complexity claims. Autonomous mode could 3x our ACV from $45K to $135K, but a single erroneous clinical submission could trigger HIPAA/FDA liability and reputational damage.',
    companyContext:
      'Clinical Revenue Cycle AI | $19M ARR | 38 hospital systems | 98.4% accuracy in human-in-the-loop mode | Seeking Series B expansion.',
    recommendedExecutives: ['cfo', 'cto', 'marketing', 'risk', 'operations'],
    sampleDocumentTitle: 'Clinical_Autonomy_Safety_Benchmark.txt',
    sampleDocumentContent: `CLINICAL AI AUTONOMY BENCHMARK (N = 12,400 CLAIMS)
Confidence > 0.97 tier covers 64% of routine imaging & lab prior-authorizations with 99.72% precision.
Remaining 36% of complex oncology/surgical claims show 91.4% precision and require RN review.
Hospital CFO Buyer Survey: 82% will approve a $90K/yr expansion module if guaranteed <0.5% denial error rate and full audit logs.`,
  },
];
