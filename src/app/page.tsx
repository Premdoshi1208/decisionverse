'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Mic,
  Volume2,
  ShieldCheck,
  Search,
  Calculator,
  FileText,
  ArrowRight,
  Play,
  CheckCircle2,
  Sparkles,
  Activity,
  Lock,
  Layers,
  Terminal,
  ChevronRight,
  Radio,
} from 'lucide-react';
import { EXECUTIVE_LIST, EXAMPLE_SCENARIOS, AI_EXECUTIVES } from '@/lib/executives';

export default function LandingPage() {
  const router = useRouter();
  const [previewSpeaker, setPreviewSpeaker] = useState<'cfo' | 'cto' | 'marketing' | 'risk' | 'operations'>('cfo');
  const [launchingDemo, setLaunchingDemo] = useState(false);

  const previewStatements: Record<string, { quote: string; toolUsed: string; metric: string; stance: string }> = {
    cfo: {
      quote:
        'I ran our cohort payback model: reallocating 65% of engineering to Enterprise AI pushes burn multiple to 1.8x unless we gate hiring behind $450K in upfront pilot commitments.',
      toolUsed: 'financial_calculator • roi(4.97, 3.20) → +55.3%',
      metric: 'CAC Payback Target: < 13.5 mos',
      stance: 'Stage-Gated Capital Approval',
    },
    cto: {
      quote:
        'We can isolate single-tenant VPC routing and SAML SSO in 6 weeks using a modular control plane, keeping 60% of engineers on core self-serve reliability.',
      toolUsed: 'tavily_search • Enterprise AI VPC & SOC2 Latency Benchmarks',
      metric: 'P95 Inference SLA: < 420ms',
      stance: 'Modular Architecture Path',
    },
    marketing: {
      quote:
        'Tavily market intelligence shows mid-market competitors raised enterprise tiers to $95K ACV. Our 14 Fortune 1000 prospects represent $1.95M in immediate category capture.',
      toolUsed: 'tavily_search • B2B Enterprise Workflow ACV Benchmarks 2026',
      metric: 'Qualified Pipeline: $1.95M',
      stance: 'Accelerated Lighthouse GTM',
    },
    risk: {
      quote:
        'Challenge on assumption #2: if enterprise procurement slips from 60 to 150 days while PLG churn stays at 4.2%, runway drops below 14 months. We need a hard circuit breaker.',
      toolUsed: 'document_analysis • Q4_Board_Financial_Brief.txt',
      metric: 'Tail-Risk Trigger: < 15 mos runway',
      stance: 'Red-Team Guardrail Enforced',
    },
    operations: {
      quote:
        'Here is the 30-60-90 execution split: Days 1–30 close 3 paid design partners; Days 31–60 ship SOC2 Type II controls; Days 61–90 unlock the 4 enterprise AE hires.',
      toolUsed: 'meeting_context • Cross-Functional Resource Sequencer',
      metric: '3 Stage-Gates Defined',
      stance: 'Phased 30-60-90 Execution',
    },
  };

  async function handleTryLiveDemo() {
    setLaunchingDemo(true);
    try {
      const scenario = EXAMPLE_SCENARIOS[0];
      const sessionId =
        typeof window !== 'undefined'
          ? localStorage.getItem('dv_session_id') || ''
          : '';

      const res = await fetch('/api/meetings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { 'x-session-id': sessionId } : {}),
        },
        body: JSON.stringify({
          title: scenario.title,
          objective: scenario.objective,
          challenge: scenario.challenge,
          companyContext: scenario.companyContext,
          selectedExecutives: scenario.recommendedExecutives,
          inlineDocument: {
            filename: scenario.sampleDocumentTitle,
            content: scenario.sampleDocumentContent,
          },
        }),
      });
      const data = await res.json();
      if (data.sessionId && typeof window !== 'undefined') {
        localStorage.setItem('dv_session_id', data.sessionId);
      }
      if (data.meeting?.id) {
        router.push(`/meeting/${data.meeting.id}?autostart=1`);
        return;
      }
    } catch {
      // Fallback to dashboard setup
    }
    router.push('/dashboard?tab=new');
  }

  const activeExec = AI_EXECUTIVES[previewSpeaker];
  const activePreview = previewStatements[previewSpeaker];

  return (
    <div className="min-h-screen bg-[#070A11] text-slate-100 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070A11]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
              <Radio className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <span className="font-semibold tracking-tight text-lg text-white">DecisionVerse</span>
              <span className="hidden sm:inline-block ml-2.5 text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800/90 text-slate-300 border border-slate-700">
                AI Executive Boardroom
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm text-slate-300">
            <a href="#preview" className="hover:text-white transition-colors">
              Interactive Boardroom
            </a>
            <a href="#executives" className="hover:text-white transition-colors">
              AI Executives
            </a>
            <a href="#capabilities" className="hover:text-white transition-colors">
              Tools & Intelligence
            </a>
            <Link href="/dashboard" className="hover:text-white transition-colors">
              Guest Dashboard
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={handleTryLiveDemo}
              disabled={launchingDemo}
              data-testid="landing-try-demo-btn"
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-800/90 hover:bg-slate-800 text-slate-200 border border-slate-700 transition-all"
            >
              <Play className="w-3.5 h-3.5 text-emerald-400" />
              {launchingDemo ? 'Launching Room...' : 'Try Live Demo'}
            </button>
            <Link
              href="/dashboard?tab=new"
              data-testid="landing-start-meeting-btn"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white shadow-sm transition-all"
            >
              Start a Meeting
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="relative pt-14 pb-16 lg:pt-20 lg:pb-24 border-b border-slate-800/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs text-slate-300 mb-6">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live Voice-Powered Multi-Agent Deliberation • Gemini + Groq Whisper & Orpheus + Tavily
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-white leading-[1.08]">
                Stress-test critical business decisions with an autonomous AI C-Suite.
              </h1>
              <p className="mt-6 text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
                DecisionVerse convenes five specialized AI executives—CFO, CTO, Marketing Director, Risk Analyst, and
                COO—in a live voice boardroom. They execute real web research, audit your documents, run financial
                models, challenge weak assumptions, and produce a board-grade decision report.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  href="/dashboard?tab=new"
                  data-testid="hero-start-meeting-btn"
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white transition-all shadow-lg shadow-blue-950/50"
                >
                  Start a Meeting
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <button
                  onClick={handleTryLiveDemo}
                  disabled={launchingDemo}
                  data-testid="hero-try-demo-btn"
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg text-sm font-medium bg-slate-900 hover:bg-slate-800 text-slate-100 border border-slate-700 transition-all"
                >
                  <Play className="w-4 h-4 text-emerald-400 fill-emerald-400" />
                  {launchingDemo ? 'Entering Live Boardroom...' : 'Try Live Demo (No Signup)'}
                </button>
              </div>

              <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-slate-800/80 text-xs text-slate-400">
                <div>
                  <div className="font-mono text-slate-200 font-semibold">5 Distinct Voices</div>
                  <div>Groq Orpheus Neural TTS</div>
                </div>
                <div>
                  <div className="font-mono text-slate-200 font-semibold">Real-Time STT</div>
                  <div>Whisper Large v3 Turbo</div>
                </div>
                <div>
                  <div className="font-mono text-slate-200 font-semibold">Verified Citations</div>
                  <div>Tavily Web & PDF Audit</div>
                </div>
                <div>
                  <div className="font-mono text-slate-200 font-semibold">Instant Guest Access</div>
                  <div>Isolated Neon Postgres</div>
                </div>
              </div>
            </div>

            {/* Interactive Boardroom Product Preview */}
            <div id="preview" className="mt-12 lg:mt-16">
              <div className="rounded-2xl border border-slate-800 bg-[#0B101C] shadow-2xl overflow-hidden">
                {/* Preview Top Bar */}
                <div className="px-4 sm:px-6 py-3.5 bg-[#0F1626] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                      LIVE BOARDROOM PREVIEW
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-slate-200">
                      Scenario: Pivot from Self-Serve PLG to Enterprise AI Platform ($14.2M ARR)
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    Click any executive below to inspect their live perspective & tool call
                  </div>
                </div>

                {/* Preview Body */}
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  {/* Left: Active Speaker Spotlight + 5 Executive Tiles */}
                  <div className="lg:col-span-8 p-5 sm:p-6 border-b lg:border-b-0 lg:border-r border-slate-800">
                    <div className="rounded-xl border border-slate-800 bg-[#080C15] p-5 flex flex-col sm:flex-row items-start sm:items-center gap-5">
                      <div className="relative shrink-0">
                        <img
                          src={activeExec.avatarUrl}
                          alt={activeExec.name}
                          className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl object-cover border-2"
                          style={{ borderColor: activeExec.accentColor }}
                        />
                        <div className="absolute -bottom-2 -right-2 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 flex items-center gap-1">
                          <span className="w-1 h-3 bg-emerald-400 rounded-full animate-voice-bar-1" />
                          <span className="w-1 h-3 bg-emerald-400 rounded-full animate-voice-bar-2" />
                          <span className="w-1 h-3 bg-emerald-400 rounded-full animate-voice-bar-3" />
                          <span className="text-[10px] font-mono text-emerald-300 ml-1">SPEAKING</span>
                        </div>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold text-white">{activeExec.name}</h3>
                          <span className={`text-xs px-2.5 py-0.5 rounded border ${activeExec.badgeColor}`}>
                            {activeExec.title}
                          </span>
                          <span className="text-xs font-mono text-slate-400 ml-auto">
                            Voice: Orpheus ({activeExec.orpheusVoice})
                          </span>
                        </div>

                        <p className="mt-3 text-sm sm:text-base text-slate-200 leading-relaxed">
                          &ldquo;{activePreview.quote}&rdquo;
                        </p>

                        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-cyan-300 font-mono">
                            <Terminal className="w-3.5 h-3.5" />
                            {activePreview.toolUsed}
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            {activePreview.stance}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 5 Executive Switcher Tiles */}
                    <div className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {EXECUTIVE_LIST.map((exec) => {
                        const isSelected = exec.id === previewSpeaker;
                        return (
                          <button
                            key={exec.id}
                            onClick={() => setPreviewSpeaker(exec.id)}
                            className={`text-left p-3 rounded-xl border transition-all ${
                              isSelected
                                ? 'bg-slate-900/95 border-blue-500 ring-1 ring-blue-500/40'
                                : 'bg-[#0D1322] border-slate-800/90 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <img
                                src={exec.avatarUrl}
                                alt={exec.name}
                                className="w-10 h-10 rounded-lg object-cover border border-slate-700"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white truncate">{exec.name}</div>
                                <div className="text-[11px] text-slate-400 truncate">{exec.shortTitle}</div>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Live Intelligence & Workflow Stage Preview */}
                  <div className="lg:col-span-4 p-5 sm:p-6 bg-[#090E19] flex flex-col justify-between">
                    <div>
                      <div className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">
                        Real-Time Decision Progress
                      </div>
                      <div className="space-y-2.5 text-xs">
                        {[
                          { label: 'Objective & Context Aligned', done: true },
                          { label: 'Relevant Executives Selected', done: true },
                          { label: 'Tavily & Financial Tools Executed', done: true },
                          { label: 'Assumptions & Risks Challenged', done: true },
                          { label: '30-60-90 Day Report Synthesized', done: false },
                        ].map((st, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800"
                          >
                            <span className={st.done ? 'text-slate-200' : 'text-slate-400'}>{st.label}</span>
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                                st.done
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-blue-500/15 text-blue-300'
                              }`}
                            >
                              {st.done ? 'VERIFIED' : 'ACTIVE'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-slate-800">
                      <div className="text-xs text-slate-400 mb-3">
                        Jump straight into this live session with microphone & voice synthesis enabled:
                      </div>
                      <button
                        onClick={handleTryLiveDemo}
                        disabled={launchingDemo}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-all"
                      >
                        <Mic className="w-4 h-4" />
                        {launchingDemo ? 'Initializing Boardroom...' : 'Launch Interactive Demo Session'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section: Meet the Five Autonomous AI Executives */}
        <section id="executives" className="py-16 lg:py-24 border-b border-slate-800/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <div className="text-xs font-mono uppercase tracking-wider text-blue-400">
                Specialized Multi-Agent Architecture
              </div>
              <h2 className="mt-2 text-2xl sm:text-3xl font-semibold text-white">
                Five independent AI executives with distinct expertise, tools, and voices.
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-400">
                An intelligent moderator routes each turn only to the most relevant executives—so agents debate real
                trade-offs, challenge unsupported assumptions, and revise their stances instead of repeating generic
                summaries.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5">
              {EXECUTIVE_LIST.map((exec) => (
                <div
                  key={exec.id}
                  className="rounded-xl border border-slate-800 bg-[#0C1220] p-5 flex flex-col justify-between hover:border-slate-700 transition-all"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <img
                        src={exec.avatarUrl}
                        alt={exec.name}
                        className="w-14 h-14 rounded-xl object-cover border border-slate-700"
                      />
                      <div>
                        <h3 className="text-sm font-semibold text-white">{exec.name}</h3>
                        <div className={`inline-block mt-1 text-[11px] px-2 py-0.5 rounded border ${exec.badgeColor}`}>
                          {exec.title}
                        </div>
                      </div>
                    </div>

                    <p className="mt-4 text-xs text-slate-300 leading-relaxed">{exec.description}</p>

                    <div className="mt-4 space-y-1.5">
                      {exec.expertise.map((skill, idx) => (
                        <div key={idx} className="text-[11px] text-slate-400 flex items-center gap-1.5">
                          <ChevronRight className="w-3 h-3 text-slate-500 shrink-0" />
                          <span>{skill}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>Voice: {exec.orpheusVoice}</span>
                    <span>{exec.preferredTools.length} Tools</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section: Capabilities & Real Tool Execution */}
        <section id="capabilities" className="py-16 lg:py-24 border-b border-slate-800/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-400">
                Verified Execution & Guardrails
              </div>
              <h2 className="mt-2 text-2xl sm:text-3xl font-semibold text-white">
                Built for real executive decision-making, not scripted chat.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-xl border border-slate-800 bg-[#0B101D] p-6">
                <div className="w-10 h-10 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center mb-4">
                  <Mic className="w-5 h-5 text-blue-400" />
                </div>
                <h3 className="text-base font-semibold text-white">
                  Turn-Based Voice & Instant Interruption
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Speak naturally via browser microphone or Push-to-Talk. Groq Whisper Large v3 Turbo transcribes your
                  voice, and Groq Orpheus synthesizes distinct executive voices in a non-overlapping audio queue. Interrupt
                  any speaker mid-sentence to pivot the debate.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0B101D] p-6">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mb-4">
                  <Search className="w-5 h-5 text-emerald-400" />
                </div>
                <h3 className="text-base font-semibold text-white">
                  Live Tavily Research, Document Audit & Math Tools
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Agents execute real Tavily web searches with clickable source URLs, inspect uploaded PDFs and briefs in a
                  sandboxed parser, and verify ROI/payback/margin math through a deterministic financial calculator.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0B101D] p-6">
                <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mb-4">
                  <FileText className="w-5 h-5 text-amber-400" />
                </div>
                <h3 className="text-base font-semibold text-white">
                  Board-Grade Decision Report & PDF Export
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Conclude any session to generate a structured Decision Report covering Executive Summary, Individual
                  Perspectives, Consensus vs. Disagreements, Cited Evidence, Risk Mitigations, and a 30-60-90 Day
                  Execution Plan downloadable as a PDF.
                </p>
              </div>
            </div>

            {/* Example Use Cases */}
            <div className="mt-12">
              <h3 className="text-sm font-mono uppercase tracking-wider text-slate-400 mb-4">
                Ready-to-Run Executive Board Scenarios
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {EXAMPLE_SCENARIOS.map((sc) => (
                  <Link
                    key={sc.id}
                    href={`/dashboard?tab=new&scenario=${sc.id}`}
                    className="group rounded-xl border border-slate-800 bg-[#0D1322] p-4 hover:border-blue-500/60 transition-all flex flex-col justify-between"
                  >
                    <div>
                      <span className="text-[11px] font-mono text-blue-400">{sc.badge}</span>
                      <h4 className="mt-1.5 text-sm font-semibold text-white group-hover:text-blue-300 transition-colors">
                        {sc.title}
                      </h4>
                      <p className="mt-2 text-xs text-slate-400 line-clamp-3">{sc.challenge}</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-300">
                      <span>Load Scenario</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#060910] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-blue-400" />
            <span className="font-semibold text-slate-200">DecisionVerse</span>
            <span>— Autonomous AI Executive Boardroom</span>
          </div>
          <div className="text-center sm:text-right">
            Demo inputs are processed by configured AI providers (Gemini, Groq, Tavily). Do not upload regulated or
            confidential PII. Recommendations support human judgment.
          </div>
        </div>
      </footer>
    </div>
  );
}
