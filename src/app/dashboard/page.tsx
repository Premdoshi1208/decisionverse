'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  PlusCircle,
  Clock,
  History,
  FileText,
  Database,
  Users,
  Settings,
  Radio,
  ArrowRight,
  Upload,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Download,
  Sparkles,
  Play,
  ShieldAlert,
} from 'lucide-react';
import {
  EXECUTIVE_LIST,
  EXAMPLE_SCENARIOS,
  AI_EXECUTIVES,
  ExecutiveId,
} from '@/lib/executives';
import { downloadDecisionReportPdf } from '@/lib/pdf';

type DashboardTab =
  | 'new'
  | 'recent'
  | 'history'
  | 'reports'
  | 'knowledge'
  | 'executives'
  | 'settings';

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get('tab') as DashboardTab) || 'new';
  const scenarioParam = searchParams.get('scenario');

  const [activeTab, setActiveTab] = useState<DashboardTab>(initialTab);
  const [sessionId, setSessionId] = useState<string>('');
  const [profile, setProfile] = useState<{ display_name: string; organization: string }>({
    display_name: 'Executive Guest',
    organization: 'Venture Labs',
  });
  const [meetings, setMeetings] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusBanner, setStatusBanner] = useState<string>('');

  // Meeting Setup Form State
  const [title, setTitle] = useState<string>(EXAMPLE_SCENARIOS[0].title);
  const [objective, setObjective] = useState<string>(EXAMPLE_SCENARIOS[0].objective);
  const [challenge, setChallenge] = useState<string>(EXAMPLE_SCENARIOS[0].challenge);
  const [companyContext, setCompanyContext] = useState<string>(EXAMPLE_SCENARIOS[0].companyContext);
  const [selectedExecutives, setSelectedExecutives] = useState<ExecutiveId[]>([
    'cfo',
    'cto',
    'marketing',
    'risk',
    'operations',
  ]);
  const [attachedDocName, setAttachedDocName] = useState<string>(EXAMPLE_SCENARIOS[0].sampleDocumentTitle);
  const [attachedDocContent, setAttachedDocContent] = useState<string>(EXAMPLE_SCENARIOS[0].sampleDocumentContent);
  const [creatingMeeting, setCreatingMeeting] = useState<boolean>(false);
  const [setupError, setSetupError] = useState<string>('');

  // Knowledge Base Upload State
  const [kbFilename, setKbFilename] = useState<string>('');
  const [kbContent, setKbContent] = useState<string>('');
  const [uploadingDoc, setUploadingDoc] = useState<boolean>(false);

  // Executive Custom Note Overrides (client/session)
  const [execVoicePrefs, setExecVoicePrefs] = useState<Record<string, string>>({
    cfo: 'autumn',
    cto: 'austin',
    marketing: 'diana',
    risk: 'daniel',
    operations: 'hannah',
  });

  useEffect(() => {
    const t = searchParams.get('tab') as DashboardTab | null;
    if (t) setActiveTab(t);
    if (scenarioParam) {
      const found = EXAMPLE_SCENARIOS.find((s) => s.id === scenarioParam);
      if (found) {
        applyScenario(found.id);
      }
    }
  }, [searchParams, scenarioParam]);

  useEffect(() => {
    void loadDashboardData();
  }, []);

  async function loadDashboardData() {
    setLoading(true);
    try {
      let storedId = typeof window !== 'undefined' ? localStorage.getItem('dv_session_id') || '' : '';
      const sesRes = await fetch('/api/session', {
        headers: storedId ? { 'x-session-id': storedId } : {},
      });
      const sesData = await sesRes.json();
      if (sesData.sessionId) {
        storedId = sesData.sessionId;
        if (typeof window !== 'undefined') {
          localStorage.setItem('dv_session_id', storedId);
        }
        setSessionId(storedId);
        if (sesData.profile) {
          setProfile({
            display_name: sesData.profile.display_name || 'Executive Guest',
            organization: sesData.profile.organization || 'Venture Labs',
          });
        }
      }

      const [mRes, dRes] = await Promise.all([
        fetch('/api/meetings', { headers: { 'x-session-id': storedId } }),
        fetch('/api/documents', { headers: { 'x-session-id': storedId } }),
      ]);
      const mData = await mRes.json();
      const dData = await dRes.json();
      setMeetings(mData.meetings || []);
      setReports(mData.reports || []);
      setDocuments(dData.documents || []);
    } catch {
      // Keep graceful state
    } finally {
      setLoading(false);
    }
  }

  function applyScenario(scenarioId: string) {
    const sc = EXAMPLE_SCENARIOS.find((s) => s.id === scenarioId);
    if (!sc) return;
    setTitle(sc.title);
    setObjective(sc.objective);
    setChallenge(sc.challenge);
    setCompanyContext(sc.companyContext);
    setSelectedExecutives(sc.recommendedExecutives);
    setAttachedDocName(sc.sampleDocumentTitle);
    setAttachedDocContent(sc.sampleDocumentContent);
    setSetupError('');
  }

  function toggleExecutive(id: ExecutiveId) {
    setSelectedExecutives((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 2) return prev; // Keep at least 2 executives for debate
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  }

  async function handleFileUploadInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setSetupError('File exceeds 5MB limit.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    setUploadingDoc(true);
    setSetupError('');
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'x-session-id': sessionId },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setSetupError(data.error || 'Upload failed');
      } else if (data.document) {
        setAttachedDocName(data.document.filename);
        setAttachedDocContent(data.document.preview || '');
        setDocuments((prev) => [data.document, ...prev]);
        setStatusBanner(`Uploaded and indexed "${data.document.filename}" for executive analysis.`);
      }
    } catch (err: any) {
      setSetupError(err?.message || 'Upload error');
    } finally {
      setUploadingDoc(false);
    }
  }

  async function handleStartMeeting(e: React.FormEvent) {
    e.preventDefault();
    setSetupError('');
    if (title.trim().length < 3) {
      setSetupError('Please enter a meeting title (at least 3 characters).');
      return;
    }
    if (challenge.trim().length < 10) {
      setSetupError('Please describe your business challenge (at least 10 characters).');
      return;
    }

    setCreatingMeeting(true);
    try {
      const res = await fetch('/api/meetings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId,
        },
        body: JSON.stringify({
          title,
          objective,
          challenge,
          companyContext,
          selectedExecutives,
          inlineDocument:
            attachedDocName && attachedDocContent
              ? { filename: attachedDocName, content: attachedDocContent }
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.meeting?.id) {
        setSetupError(data.error || 'Failed to start meeting');
        setCreatingMeeting(false);
        return;
      }
      if (data.sessionId && typeof window !== 'undefined') {
        localStorage.setItem('dv_session_id', data.sessionId);
        setSessionId(data.sessionId);
      }
      router.push(`/meeting/${data.meeting.id}?autostart=1`);
    } catch (err: any) {
      setSetupError(err?.message || 'Network error');
      setCreatingMeeting(false);
    }
  }

  async function handleAddKnowledgeDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!kbFilename.trim() || !kbContent.trim()) return;
    setUploadingDoc(true);
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId,
        },
        body: JSON.stringify({
          filename: kbFilename.trim(),
          content: kbContent.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.document) {
        setDocuments((prev) => [data.document, ...prev]);
        setKbFilename('');
        setKbContent('');
        setStatusBanner(`Saved "${data.document.filename}" to session Knowledge Base.`);
      }
    } finally {
      setUploadingDoc(false);
    }
  }

  async function handleDeleteDocument(docId: string) {
    await fetch(`/api/documents?id=${encodeURIComponent(docId)}`, {
      method: 'DELETE',
      headers: { 'x-session-id': sessionId },
    });
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
  }

  async function handleDeleteMeeting(meetingId: string) {
    await fetch(`/api/meetings/${encodeURIComponent(meetingId)}`, {
      method: 'DELETE',
      headers: { 'x-session-id': sessionId },
    });
    setMeetings((prev) => prev.filter((m) => m.id !== meetingId));
    setReports((prev) => prev.filter((r) => r.meeting_id !== meetingId));
    setStatusBanner('Meeting and associated records deleted.');
  }

  async function handlePurgeAllSessionData() {
    await fetch('/api/session', {
      method: 'DELETE',
      headers: { 'x-session-id': sessionId },
    });
    setMeetings([]);
    setReports([]);
    setDocuments([]);
    setStatusBanner('All guest session data, transcripts, documents, and reports have been permanently deleted.');
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/session', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-session-id': sessionId,
      },
      body: JSON.stringify({
        displayName: profile.display_name,
        organization: profile.organization,
        preferences: { execVoicePrefs },
      }),
    });
    setStatusBanner('Session profile and voice preferences saved.');
  }

  const navItems: Array<{ id: DashboardTab; label: string; icon: any; count?: number }> = [
    { id: 'new', label: 'Create New Meeting', icon: PlusCircle },
    { id: 'recent', label: 'Recent Meetings', icon: Clock, count: meetings.slice(0, 5).length },
    { id: 'history', label: 'Meeting History', icon: History, count: meetings.length },
    { id: 'reports', label: 'Saved Decision Reports', icon: FileText, count: reports.length },
    { id: 'knowledge', label: 'Knowledge Base', icon: Database, count: documents.length },
    { id: 'executives', label: 'Executive Configuration', icon: Users, count: 5 },
    { id: 'settings', label: 'Settings & Privacy', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#070A11] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0A0F1C]/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
                <Radio className="w-4 h-4 text-blue-400" />
              </div>
              <span className="font-semibold text-white">DecisionVerse</span>
            </Link>
            <span className="text-slate-600">/</span>
            <span className="text-xs sm:text-sm text-slate-300 font-medium">Executive Workspace</span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>{profile.display_name}</span>
              <span className="text-slate-500 font-mono">({sessionId.slice(0, 12) || 'Guest'})</span>
            </div>
            <button
              onClick={() => setActiveTab('new')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-all"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              New Meeting
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-1.5">
          <div className="p-3 rounded-xl border border-slate-800 bg-[#0B101D] mb-4">
            <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
              Instant Guest Session
            </div>
            <div className="text-xs text-slate-300 mt-1">
              No signup required. All meetings, transcripts, and PDF reports are isolated to your session.
            </div>
          </div>

          <nav className="space-y-1" aria-label="Dashboard Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  data-testid={`nav-tab-${item.id}`}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-blue-600/15 text-blue-300 border border-blue-500/40'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {typeof item.count === 'number' && (
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Third-Party AI Notice */}
          <div className="mt-6 p-3.5 rounded-xl border border-amber-500/20 bg-amber-500/5 text-[11px] text-amber-200/80 leading-relaxed">
            <div className="flex items-center gap-1.5 font-semibold text-amber-300 mb-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              Data & AI Provider Notice
            </div>
            Demo inputs are processed by Google Gemini, Groq (Whisper & Orpheus), and Tavily Search. Avoid uploading
            confidential personal data or regulated secrets.
          </div>
        </aside>

        {/* Main Content Panel */}
        <section className="lg:col-span-9">
          {statusBanner && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center justify-between">
              <span>{statusBanner}</span>
              <button onClick={() => setStatusBanner('')} className="text-emerald-300 hover:underline ml-4">
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: CREATE NEW MEETING (MEETING SETUP) */}
          {activeTab === 'new' && (
            <div className="rounded-2xl border border-slate-800 bg-[#0B101D] p-5 sm:p-7">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
                <div>
                  <h1 className="text-xl font-semibold text-white">Configure Executive Boardroom Session</h1>
                  <p className="text-xs sm:text-sm text-slate-400 mt-1">
                    Define your strategic business challenge, select AI executives, attach context documents, and launch
                    the live voice boardroom.
                  </p>
                </div>
              </div>

              {/* Example Scenario Presets */}
              <div className="mt-5">
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-2.5">
                  Load Example Business Scenario (Optional)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {EXAMPLE_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => applyScenario(sc.id)}
                      data-testid={`scenario-preset-${sc.id}`}
                      className={`text-left p-3 rounded-xl border transition-all ${
                        title === sc.title
                          ? 'bg-blue-600/10 border-blue-500/60 text-white'
                          : 'bg-[#0F1628] border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-blue-400">
                        <span>{sc.category}</span>
                        <span>{sc.badge}</span>
                      </div>
                      <div className="text-xs font-semibold text-white mt-1">{sc.title}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Setup Form */}
              <form onSubmit={handleStartMeeting} className="mt-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Meeting Title *
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      data-testid="setup-title-input"
                      placeholder="e.g., Q3 Enterprise AI Pricing & Architecture Pivot"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Meeting Objective *
                    </label>
                    <input
                      type="text"
                      value={objective}
                      onChange={(e) => setObjective(e.target.value)}
                      data-testid="setup-objective-input"
                      placeholder="e.g., Decide on $3.2M capital allocation and 90-day roadmap"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Business Challenge & Strategic Dilemma *
                  </label>
                  <textarea
                    rows={4}
                    value={challenge}
                    onChange={(e) => setChallenge(e.target.value)}
                    data-testid="setup-challenge-input"
                    placeholder="Describe the core problem, trade-offs, options under consideration, and timeline constraints..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Company Context & Key Metrics (ARR, Burn, Runway, Team Size, Gross Margin)
                  </label>
                  <textarea
                    rows={2}
                    value={companyContext}
                    onChange={(e) => setCompanyContext(e.target.value)}
                    data-testid="setup-context-input"
                    placeholder="e.g., Series B SaaS | $14.2M ARR | $380K/mo net burn | 22 mos runway | 76% Gross Margin"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Select AI Executives */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-medium text-slate-300">
                      Select Participating AI Executives ({selectedExecutives.length} of 5 selected)
                    </label>
                    <span className="text-[11px] text-slate-400">Minimum 2 required for debate</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                    {EXECUTIVE_LIST.map((exec) => {
                      const active = selectedExecutives.includes(exec.id);
                      return (
                        <button
                          key={exec.id}
                          type="button"
                          onClick={() => toggleExecutive(exec.id)}
                          data-testid={`select-exec-${exec.id}`}
                          className={`p-3 rounded-xl border text-left transition-all ${
                            active
                              ? 'bg-slate-900 border-blue-500/70 ring-1 ring-blue-500/30'
                              : 'bg-[#070B14] border-slate-800/80 opacity-60 hover:opacity-90'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <img
                              src={exec.avatarUrl}
                              alt={exec.name}
                              className="w-9 h-9 rounded-lg object-cover border border-slate-700"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">{exec.name}</div>
                              <div className="text-[10px] text-slate-400 truncate">{exec.shortTitle}</div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Document Upload / Brief Context */}
                <div className="p-4 rounded-xl border border-slate-800 bg-[#080C16]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5 text-blue-400" />
                        Briefing Document / Financial Memo (PDF or Text)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Executives will inspect this document using the sandboxed Document Analysis tool.
                      </div>
                    </div>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingDoc ? 'Uploading...' : 'Upload PDF / TXT'}
                      <input
                        type="file"
                        accept=".txt,.md,.csv,.json,.pdf"
                        onChange={handleFileUploadInput}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <input
                      type="text"
                      value={attachedDocName}
                      onChange={(e) => setAttachedDocName(e.target.value)}
                      placeholder="Document Filename (e.g., Q4_Board_Brief.txt)"
                      className="px-3 py-1.5 rounded bg-[#0B101D] border border-slate-800 text-xs text-slate-200 font-mono"
                    />
                    <textarea
                      rows={3}
                      value={attachedDocContent}
                      onChange={(e) => setAttachedDocContent(e.target.value)}
                      placeholder="Paste or edit briefing document excerpts, financial tables, or technical requirements..."
                      className="px-3 py-2 rounded bg-[#0B101D] border border-slate-800 text-xs text-slate-300 font-mono"
                    />
                  </div>
                </div>

                {setupError && (
                  <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                    {setupError}
                  </div>
                )}

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="submit"
                    disabled={creatingMeeting}
                    data-testid="launch-boardroom-submit-btn"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white shadow-lg shadow-blue-950/50 transition-all"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    {creatingMeeting ? 'Convening AI Executive Board...' : 'Start Live Boardroom Meeting'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 2 & 3: RECENT MEETINGS & MEETING HISTORY */}
          {(activeTab === 'recent' || activeTab === 'history') && (
            <div className="rounded-2xl border border-slate-800 bg-[#0B101D] p-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    {activeTab === 'recent' ? 'Recent Boardroom Sessions' : 'Complete Meeting History'}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Re-enter active boardrooms, review full transcripts, or inspect final decision reports.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab('new')}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white"
                >
                  + New Session
                </button>
              </div>

              {meetings.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm text-slate-400">No boardroom sessions recorded in this guest session yet.</p>
                  <button
                    onClick={() => setActiveTab('new')}
                    className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 text-white"
                  >
                    Create Your First Meeting
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {(activeTab === 'recent' ? meetings.slice(0, 5) : meetings).map((m) => (
                    <div
                      key={m.id}
                      className="p-4 rounded-xl border border-slate-800 bg-[#0E1526] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                              m.status === 'completed'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                            }`}
                          >
                            {m.status}
                          </span>
                          <h3 className="text-sm font-semibold text-white">{m.title}</h3>
                        </div>
                        <p className="text-xs text-slate-400 line-clamp-2">{m.objective}</p>
                        <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-500 pt-1">
                          <span>Rounds: {m.round_count}/{m.max_rounds}</span>
                          <span>Messages: {m.message_count || 0}</span>
                          <span>Tool Calls: {m.tool_count || 0}</span>
                          <span>{new Date(m.created_at).toLocaleString()}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          href={`/meeting/${m.id}`}
                          className="px-3.5 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white"
                        >
                          {m.status === 'completed' ? 'View Room & Report' : 'Resume Boardroom'}
                        </Link>
                        <button
                          onClick={() => handleDeleteMeeting(m.id)}
                          title="Delete Meeting"
                          className="p-2 rounded-lg bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-800"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SAVED DECISION REPORTS */}
          {activeTab === 'reports' && (
            <div className="rounded-2xl border border-slate-800 bg-[#0B101D] p-6">
              <div className="pb-4 border-b border-slate-800">
                <h2 className="text-lg font-semibold text-white">Saved Executive Decision Reports</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Structured boardroom syntheses with executive perspectives, cited evidence, and downloadable PDFs.
                </p>
              </div>

              {reports.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  No decision reports generated yet. Conclude any live meeting to synthesize a full report.
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  {reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="p-5 rounded-xl border border-slate-800 bg-[#0E1526] space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-mono text-emerald-400">
                            {rep.confidence_level}
                          </span>
                          <h3 className="text-base font-semibold text-white mt-0.5">
                            {rep.meeting_title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              downloadDecisionReportPdf({
                                meetingTitle: rep.meeting_title,
                                meetingObjective: rep.meeting_objective,
                                report: rep,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download PDF
                          </button>
                          <Link
                            href={`/meeting/${rep.meeting_id}?view=report`}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200"
                          >
                            Open Full Report
                          </Link>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{rep.executive_summary}</p>
                      <div className="p-3 rounded-lg bg-slate-900/90 border border-slate-800 text-xs text-blue-200">
                        <strong className="text-white">Final Recommendation: </strong>
                        {rep.final_recommendation}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: KNOWLEDGE BASE */}
          {activeTab === 'knowledge' && (
            <div className="rounded-2xl border border-slate-800 bg-[#0B101D] p-6 space-y-6">
              <div className="pb-4 border-b border-slate-800">
                <h2 className="text-lg font-semibold text-white">Company Knowledge Base & Briefing Documents</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Documents stored here are automatically available to the AI executives&apos; Document Analysis tool
                  during boardroom sessions.
                </p>
              </div>

              <form onSubmit={handleAddKnowledgeDoc} className="p-4 rounded-xl border border-slate-800 bg-[#0E1526] space-y-3">
                <div className="text-xs font-semibold text-white">Add New Briefing Document</div>
                <input
                  type="text"
                  value={kbFilename}
                  onChange={(e) => setKbFilename(e.target.value)}
                  placeholder="Document Title (e.g., Q1_Pricing_Sensitivity_Study.txt)"
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-white"
                  required
                />
                <textarea
                  rows={4}
                  value={kbContent}
                  onChange={(e) => setKbContent(e.target.value)}
                  placeholder="Paste financial metrics, product architecture notes, or competitive intelligence..."
                  className="w-full px-3 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-white font-mono"
                  required
                />
                <button
                  type="submit"
                  disabled={uploadingDoc}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white"
                >
                  {uploadingDoc ? 'Saving...' : 'Save to Knowledge Base'}
                </button>
              </form>

              <div className="space-y-3">
                {documents.length === 0 ? (
                  <div className="text-xs text-slate-400 py-6 text-center">
                    No custom documents uploaded yet. Scenario briefs are automatically attached when you start a meeting.
                  </div>
                ) : (
                  documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-4 rounded-xl border border-slate-800 bg-[#0E1526] flex items-start justify-between gap-4"
                    >
                      <div>
                        <div className="text-xs font-semibold text-white font-mono">{doc.filename}</div>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">{doc.preview || doc.summary}</p>
                      </div>
                      <button
                        onClick={() => handleDeleteDocument(doc.id)}
                        className="p-1.5 rounded bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 6: EXECUTIVE CONFIGURATION */}
          {activeTab === 'executives' && (
            <div className="rounded-2xl border border-slate-800 bg-[#0B101D] p-6 space-y-5">
              <div className="pb-4 border-b border-slate-800">
                <h2 className="text-lg font-semibold text-white">AI Executive Roster & Voice Configuration</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Inspect each autonomous executive&apos;s domain instructions, assigned Groq Orpheus voice, and tool
                  permissions.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {EXECUTIVE_LIST.map((exec) => (
                  <div
                    key={exec.id}
                    className="p-4 rounded-xl border border-slate-800 bg-[#0E1526] flex flex-col sm:flex-row items-start gap-4"
                  >
                    <img
                      src={exec.avatarUrl}
                      alt={exec.name}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-700 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-white">{exec.name}</h3>
                          <span className={`text-[11px] px-2 py-0.5 rounded border ${exec.badgeColor}`}>
                            {exec.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-slate-400">Orpheus Voice:</span>
                          <select
                            value={execVoicePrefs[exec.id] || exec.orpheusVoice}
                            onChange={(e) =>
                              setExecVoicePrefs((prev) => ({ ...prev, [exec.id]: e.target.value }))
                            }
                            className="px-2.5 py-1 rounded bg-[#070B14] border border-slate-700 text-xs text-white font-mono"
                          >
                            {['autumn', 'diana', 'hannah', 'austin', 'daniel', 'troy'].map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 mt-2">{exec.systemPrompt}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                        <span>Authorized Tools:</span>
                        {exec.preferredTools.map((t) => (
                          <span key={t} className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-cyan-300">
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 7: SETTINGS & PRIVACY */}
          {activeTab === 'settings' && (
            <div className="rounded-2xl border border-slate-800 bg-[#0B101D] p-6 space-y-6">
              <div className="pb-4 border-b border-slate-800">
                <h2 className="text-lg font-semibold text-white">Session Settings, Cost Guardrails & Data Privacy</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Manage your guest profile or permanently delete all meetings, transcripts, and uploaded documents.
                </p>
              </div>

              <form onSubmit={handleSaveSettings} className="space-y-4 max-w-lg">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Board Chair Display Name
                  </label>
                  <input
                    type="text"
                    value={profile.display_name}
                    onChange={(e) => setProfile((p) => ({ ...p, display_name: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Organization / Company Name
                  </label>
                  <input
                    type="text"
                    value={profile.organization}
                    onChange={(e) => setProfile((p) => ({ ...p, organization: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-lg bg-[#070B14] border border-slate-800 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white"
                >
                  Save Profile Settings
                </button>
              </form>

              <div className="pt-6 border-t border-slate-800">
                <h3 className="text-sm font-semibold text-rose-400">Delete All Session Data</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-xl">
                  Immediately purge all meetings, voice transcripts, tool call logs, research sources, uploaded
                  documents, and generated decision reports associated with session <code className="text-slate-200">{sessionId}</code> from Neon PostgreSQL.
                </p>
                <button
                  type="button"
                  onClick={handlePurgeAllSessionData}
                  data-testid="purge-session-data-btn"
                  className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete All My Meeting Data
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#070A11] text-slate-300 flex items-center justify-center text-sm font-mono">
          Loading DecisionVerse Executive Workspace...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
