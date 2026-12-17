# DecisionVerse — Live, Voice-Powered AI Executive Boardroom

**DecisionVerse** is a full-stack, voice-powered AI executive boardroom SaaS platform where founders, executives, and operators convene live virtual strategy sessions with five autonomous AI executives (**CFO, CTO, Marketing Director, Risk Analyst, and Operations Director**).

Rather than acting as a single-persona chatbot or scripted demo, DecisionVerse orchestrates a bounded multi-agent workflow where each executive has distinct domain expertise, tools, conversation state, and neural voice synthesis—researching live market data via **Tavily**, auditing uploaded documents, executing deterministic financial models, challenging weak assumptions, and producing a downloadable **Final Executive Decision Report (PDF)**.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Next.js 14 React / TypeScript Client"]
        LP["Premium Landing Page & Interactive Preview"]
        DB_UI["No-Signup Guest Workspace Dashboard"]
        BR["Live Virtual Boardroom UI"]
        MIC["Browser MediaRecorder (Mic / Push-to-Talk)"]
        VQ["BoardroomVoiceController (Non-Overlapping Audio Queue + Instant Interruption)"]
        PDF["jsPDF Client Report Generator"]
    end

    subgraph Server["Next.js Server-Side API Routes"]
        AUTH["Session Isolation (HMAC Token + Rate Limiter + Usage Guardrails)"]
        ORCH["Moderator & Multi-Agent Orchestrator (Bounded SSE Stream)"]
        TOOLS["Real Agent Tool Executor + Untrusted Data Sanitizer"]
        STT_API["POST /api/voice/transcribe"]
        TTS_API["POST /api/voice/synthesize"]
        REP_API["POST /api/meetings/[id]/report"]
    end

    subgraph External["External AI & Data Infrastructure"]
        GEMINI["Google Gemini API (gemini-3.1-flash-lite)"]
        GROQ_W["Groq Whisper (whisper-large-v3-turbo)"]
        GROQ_O["Groq Orpheus TTS (canopylabs/orpheus-v1-english)"]
        GROQ_LLM["Groq Reasoning Failover (openai/gpt-oss-120b)"]
        TAVILY["Tavily Search API (Real-Time Web Citations)"]
        NEON[("Neon Serverless PostgreSQL")]
    end

    MIC -->|"WebM/WAV Audio"| STT_API --> GROQ_W
    STT_API -->|"Transcribed Speech"| BR
    BR -->|"POST /api/meetings/[id]/turn (SSE)"| ORCH
    ORCH -->|"Selects 2-3 Relevant Executives"| GEMINI
    GEMINI -.->|"Automatic Quota/Error Failover"| GROQ_LLM
    ORCH --> TOOLS
    TOOLS --> TAVILY
    TOOLS --> NEON
    ORCH -->|"SSE Stream: tool_completed, agent_message, stage_update"| BR
    BR -->|"Enqueue Executive Turn"| VQ
    VQ --> TTS_API --> GROQ_O
    REP_API --> NEON
    REP_API --> PDF
```

---

## Meet the Five Autonomous AI Executives

| Executive | Role | Orpheus Voice | Primary Domain & Responsibilities | Authorized Tools |
| :--- | :--- | :--- | :--- | :--- |
| **Sarah Chen** | Chief Financial Officer (`cfo`) | `autumn` | Budgets, CAC/LTV unit economics, burn multiples, gross margin sensitivity, payback periods | `financial_calculator`, `document_analysis`, `tavily_search`, `previous_findings` |
| **Alex Morgan** | Chief Technology Officer (`cto`) | `austin` | Distributed systems architecture, AI/cloud latency & cost, SOC2/HIPAA security, build-vs-buy | `tavily_search`, `document_analysis`, `financial_calculator`, `previous_findings` |
| **Maya Patel** | Marketing Director (`marketing`) | `diana` | Competitive intelligence, willingness-to-pay, PLG vs. Enterprise GTM velocity, positioning | `tavily_search`, `document_analysis`, `previous_findings`, `meeting_context` |
| **Daniel Brooks** | Risk Analyst (`risk`) | `daniel` | Pre-mortem stress testing, assumption auditing, regulatory liability, tail-risk guardrails | `tavily_search`, `previous_findings`, `document_analysis`, `financial_calculator` |
| **Emma Wilson** | Operations Director (`operations`) | `hannah` | 30-60-90 day execution roadmaps, cross-functional resource allocation, onboarding SLAs, KPIs | `meeting_context`, `previous_findings`, `financial_calculator`, `document_analysis` |

---

## Real Agent Tools & Security Sandboxing

1. **`tavily_search`** — Executes real-time web research via the Tavily API, persisting source titles, URLs, relevance scores, and snippets to Neon PostgreSQL (`dv_research_sources`).
2. **`document_analysis`** — Parses uploaded PDF and text briefing documents (`dv_knowledge_documents`), extracting financial/operational metrics and matching excerpts.
3. **`financial_calculator`** — A zero-`eval()` recursive-descent mathematical parser supporting arithmetic and financial functions (`roi(gain, cost)`, `margin(rev, cost)`, `payback(cac, monthly_gp)`, `runway(cash, burn)`).
4. **`meeting_context`** — Retrieves structured company metrics, round progress, and objective constraints.
5. **`previous_findings`** — Retrieves prior executive stances and tool outputs from earlier rounds so agents can directly agree, challenge, or revise recommendations.

**Prompt Injection & Untrusted Content Defense:** All external web snippets and uploaded documents pass through `sanitizeUntrustedContent()` before entering agent prompts, stripping control characters, `<system>` tags, and instruction-override directives.

---

## Database Schema (Neon PostgreSQL)

Managed via `scripts/migrate.ts` (`npm run db:migrate`):

- `dv_guest_sessions` — Guest profile, preferences, and session timestamps.
- `dv_knowledge_documents` — Uploaded PDF/text documents isolated by `session_id`.
- `dv_meetings` — Meeting setup, selected executives, workflow stage progression, round counters, and synthesized intelligence JSON.
- `dv_messages` — Full timestamped conversation transcript with executive stances and citations.
- `dv_tool_calls` — Audit log of every agent tool invocation, input parameters, output JSON, and latency.
- `dv_research_sources` — Verified web and document citations linked to each meeting.
- `dv_decision_reports` — Structured final decision reports with executive perspectives, consensus, disagreements, risks, and 30-60-90 day action plans.
- `dv_usage_guardrails` — Daily server-side call counters preventing anonymous quota exhaustion.

---

## Local Setup & Development Instructions

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Premdoshi1208/decisionverse.git
cd decisionverse
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Populate `.env`:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.1-flash-lite
GROQ_API_KEY=your_groq_api_key
GROQ_STT_MODEL=whisper-large-v3-turbo
GROQ_TTS_MODEL=canopylabs/orpheus-v1-english
GROQ_FALLBACK_LLM_MODEL=openai/gpt-oss-120b
TAVILY_API_KEY=your_tavily_api_key
DATABASE_URL=postgresql://user:pass@ep-host.us-east-2.aws.neon.tech/neondb?sslmode=require
SESSION_SECRET=your_random_32_byte_secret
```

### 3. Run Database Migrations

```bash
npm run db:migrate
```

### 4. Start the Application

```bash
# Development server
npm run dev

# Production build & start
npm run build
npm start
```

Open `http://localhost:3000`.

---

## Testing

```bash
# Run Unit, Agent Tool, Voice Queue & Neon Database Integration Tests (Vitest)
npm test

# Run End-to-End Browser & API Verification Suite (Playwright across Desktop 1440x900 & Mobile 390x844)
npm run test:e2e
```

---

## Deployment on Render

1. Push the repository to GitHub (`Dockerfile` and `render.yaml` are included at the root).
2. In Render, create a new **Web Service** connected to the GitHub repository (or apply Blueprint via `render.yaml`).
3. Configure the environment variables (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `TAVILY_API_KEY`, `DATABASE_URL`, `SESSION_SECRET`) on the server.
4. Render builds the multi-stage `Dockerfile` and monitors `/api/health`.

---

## Known Limitations & Governance

- **Human Decision Governance:** DecisionVerse synthesizes multi-agent debate and verified data to support—never replace—human executive judgment and fiduciary responsibility.
- **Third-Party AI Processing:** Demo audio, prompts, and uploaded briefs are processed by configured providers (Google Gemini, Groq Whisper/Orpheus, Tavily). Users are advised not to upload confidential PII or regulated trade secrets in public guest mode.
- **Render Free Plan Spin-Down:** On Render's free tier, instances may spin down after 15 minutes of inactivity, causing a 20–40 second cold start on the initial request.
