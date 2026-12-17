'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  Send,
  PhoneOff,
  FileText,
  Download,
  Search,
  Terminal,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Clock,
  Radio,
  Sparkles,
  ChevronRight,
  ArrowLeft,
  ShieldCheck,
  Activity,
  MessageSquare,
  Layers,
} from 'lucide-react';
import {
  AI_EXECUTIVES,
  EXECUTIVE_LIST,
  ExecutiveId,
} from '@/lib/executives';
import { BoardroomVoiceController, VoiceEngineState } from '@/lib/voice';
import { downloadDecisionReportPdf } from '@/lib/pdf';

const WORKFLOW_STAGE_LABELS = [
  { id: 'objective_aligned', label: 'Objective & Context Aligned' },
  { id: 'executives_briefed', label: 'Relevant Executives Selected' },
  { id: 'evidence_gathered', label: 'Research & Financial Tools Executed' },
  { id: 'assumptions_challenged', label: 'Assumptions & Trade-offs Debated' },
  { id: 'alternatives_modeled', label: 'Alternative Strategies Evaluated' },
  { id: 'recommendations_formed', label: 'Executive Recommendations Synthesized' },
  { id: 'decision_report_ready', label: 'Final Decision Report Generated' },
];

export default function LiveBoardroomPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const meetingId = params.id;
  const autoStart = searchParams.get('autostart') === '1';
  const initialView = searchParams.get('view') === 'report' ? 'report' : 'boardroom';

  const [sessionId, setSessionId] = useState<string>('');
  const [meeting, setMeeting] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [toolCalls, setToolCalls] = useState<any[]>([]);
  const [researchSources, setResearchSources] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'boardroom' | 'report'>(initialView);

  // Right sidebar tab in boardroom
  const [rightTab, setRightTab] = useState<'transcript' | 'research' | 'intelligence'>('transcript');

  // Orchestrator & Agent Execution State
  const [isTurnRunning, setIsTurnRunning] = useState<boolean>(false);
  const [thinkingAgentId, setThinkingAgentId] = useState<ExecutiveId | null>(null);
  const [thinkingStatus, setThinkingStatus] = useState<string>('');
  const [moderatorNote, setModeratorNote] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<string>('');

  // Voice & Audio Playback State
  const [voiceState, setVoiceState] = useState<VoiceEngineState>({
    activeSpeakerId: null,
    activeMessageId: null,
    queueLength: 0,
    isPlaying: false,
    ttsProvider: 'idle',
    voiceEnabled: true,
  });
  const voiceControllerRef = useRef<BoardroomVoiceController | null>(null);
  const turnAbortControllerRef = useRef<AbortController | null>(null);

  // Microphone Recording State
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [micMuted, setMicMuted] = useState<boolean>(false);
  const [micStatusNote, setMicStatusNote] = useState<string>('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // User Input & Addressed Executive
  const [inputText, setInputText] = useState<string>('');
  const [addressedTo, setAddressedTo] = useState<ExecutiveId | 'all'>('all');

  // Meeting Timer
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Report generation loading
  const [generatingReport, setGeneratingReport] = useState<boolean>(false);

  const autoStartedRef = useRef<boolean>(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem('dv_session_id') || '' : '';
    setSessionId(stored);
    const controller = new BoardroomVoiceController((st) => {
      setVoiceState(st);
    }, stored);
    voiceControllerRef.current = controller;

    return () => {
      controller.interruptAll();
      if (turnAbortControllerRef.current) {
        turnAbortControllerRef.current.abort();
      }
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (meetingId) {
      void loadMeetingState();
    }
  }, [meetingId]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, thinkingAgentId]);

  async function loadMeetingState() {
    setLoading(true);
    try {
      const storedId = typeof window !== 'undefined' ? localStorage.getItem('dv_session_id') || '' : '';
      const res = await fetch(`/api/meetings/${encodeURIComponent(meetingId)}`, {
        headers: storedId ? { 'x-session-id': storedId } : {},
      });
      const data = await res.json();
      if (res.ok && data.meeting) {
        setMeeting(data.meeting);
        setMessages(
          (data.messages || []).map((m: any) => ({
            id: m.id,
            senderType: m.sender_type,
            agentId: m.agent_id,
            senderName: m.sender_name,
            senderRole: m.sender_role,
            addressedTo: m.addressed_to,
            content: m.content,
            stance: m.stance,
            roundNumber: m.round_number,
            citations: m.citations_json || [],
            createdAt: m.created_at,
          }))
        );
        setToolCalls(data.toolCalls || []);
        setResearchSources(data.researchSources || []);
        if (data.report) {
          setReport(data.report);
          if (searchParams.get('view') === 'report') {
            setViewMode('report');
          }
        }

        // If autostart=1 and no messages yet, kick off Round 1 automatically
        if (autoStart && !autoStartedRef.current && (data.messages || []).length === 0) {
          autoStartedRef.current = true;
          setTimeout(() => {
            void runBoardroomTurn(
              'Please begin Round 1: analyze our business challenge, execute your verification tools, and present your opening recommendations.',
              'all'
            );
          }, 300);
        }
      } else {
        setErrorBanner(data.error || 'Could not load meeting');
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Network error loading meeting');
    } finally {
      setLoading(false);
    }
  }

  /**
   * Interrupts current speaking agent AND cancels any pending SSE turn stream,
   * allowing the user to immediately take the floor.
   */
  function handleInterruptAll() {
    voiceControllerRef.current?.interruptAll();
    if (turnAbortControllerRef.current) {
      try {
        turnAbortControllerRef.current.abort();
      } catch {}
      turnAbortControllerRef.current = null;
    }
    setIsTurnRunning(false);
    setThinkingAgentId(null);
    setThinkingStatus('Interrupted by Board Chair — Ready for your direction.');
  }

  /**
   * Executes a live turn via Server-Sent Events (SSE) and streams each executive's tool calls,
   * transcript messages, and voice audio into the boardroom.
   */
  async function runBoardroomTurn(messageText: string, targetExec: ExecutiveId | 'all' = addressedTo) {
    if (isTurnRunning) {
      handleInterruptAll();
    }

    setErrorBanner('');
    setIsTurnRunning(true);
    setThinkingStatus('Moderator evaluating discussion context...');

    const abortController = new AbortController();
    turnAbortControllerRef.current = abortController;

    const cleanMsg = messageText.trim();
    if (cleanMsg) {
      const optimisticUserMsg = {
        id: `usr_${Date.now()}`,
        senderType: 'user',
        agentId: null,
        senderName: 'Board Chair (You)',
        senderRole: 'Decision Maker',
        addressedTo: targetExec,
        content: cleanMsg,
        stance: 'directive',
        roundNumber: (meeting?.round_count || 0) + 1,
        citations: [],
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUserMsg]);
    }

    try {
      const storedId = typeof window !== 'undefined' ? localStorage.getItem('dv_session_id') || sessionId : sessionId;
      const res = await fetch(`/api/meetings/${encodeURIComponent(meetingId)}/turn`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(storedId ? { 'x-session-id': storedId } : {}),
        },
        body: JSON.stringify({
          message: cleanMsg,
          addressedTo: targetExec,
          stream: true,
        }),
        signal: abortController.signal,
      });

      if (!res.ok || !res.body) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Turn request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';

        for (const block of chunks) {
          const dataLine = block
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!dataLine) continue;

          try {
            const evt = JSON.parse(dataLine.slice(6));
            handleSSEEvent(evt);
          } catch {
            // Skip malformed frame
          }
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorBanner(err?.message || 'Error during boardroom turn');
      }
    } finally {
      setIsTurnRunning(false);
      setThinkingAgentId(null);
      setThinkingStatus('');
      turnAbortControllerRef.current = null;
    }
  }

  function handleSSEEvent(evt: any) {
    const { type, payload } = evt;
    if (type === 'moderator_routing') {
      setModeratorNote(payload.rationale || '');
    } else if (type === 'agent_thinking') {
      setThinkingAgentId(payload.agentId);
      setThinkingStatus(`${payload.agentName} (${payload.title}): ${payload.status}`);
    } else if (type === 'tool_started') {
      setThinkingStatus(`${payload.agentName} executing tool: ${payload.toolName}...`);
    } else if (type === 'tool_completed') {
      setToolCalls((prev) => [
        ...prev,
        {
          id: payload.toolCallId,
          agent_id: payload.agentId,
          agent_name: payload.agentName,
          tool_name: payload.toolName,
          input_json: payload.input,
          output_json: payload.output,
          duration_ms: payload.durationMs,
          created_at: new Date().toISOString(),
        },
      ]);
      if (Array.isArray(payload.sources) && payload.sources.length > 0) {
        setResearchSources((prev) => [
          ...payload.sources.map((s: any) => ({
            id: s.id,
            agent_id: payload.agentId,
            title: s.title,
            url: s.url,
            snippet: s.snippet,
            source_type: s.sourceType,
            relevance_score: s.relevanceScore,
          })),
          ...prev,
        ]);
      }
    } else if (type === 'agent_message') {
      setThinkingAgentId(null);
      setMessages((prev) => [...prev, payload]);
      voiceControllerRef.current?.enqueue({
        id: payload.id,
        agentId: payload.agentId,
        text: payload.content,
        voice: payload.orpheusVoice,
      });
    } else if (type === 'stage_update') {
      setMeeting((prev: any) =>
        prev
          ? {
              ...prev,
              current_stage: payload.currentStage,
              completed_stages: payload.completedStages,
              round_count: payload.roundCount,
              max_rounds: payload.maxRounds,
            }
          : prev
      );
    } else if (type === 'intelligence_update') {
      setMeeting((prev: any) =>
        prev
          ? {
              ...prev,
              intelligence_json: payload.intelligence,
              agent_states_json: payload.agentStates,
            }
          : prev
      );
    } else if (type === 'error') {
      setErrorBanner(payload.message || 'Agent workflow error');
    }
  }

  async function handleSendText(e: React.FormEvent) {
    e.preventDefault();
    if (!inputText.trim()) return;
    const text = inputText;
    setInputText('');
    await runBoardroomTurn(text, addressedTo);
  }

  /**
   * Browser Microphone Recording -> Groq whisper-large-v3-turbo transcription -> Boardroom Orchestrator
   */
  async function startMicrophoneRecording() {
    if (micMuted) {
      setMicStatusNote('Microphone is muted. Unmute to record voice.');
      return;
    }
    // Interrupt current speaker when user starts speaking
    handleInterruptAll();
    setMicStatusNote('');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicStatusNote('Browser microphone API unavailable in this environment. Use text input below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (audioBlob.size < 200) {
          setMicStatusNote('Recording was too short. Try speaking for at least 1 second.');
          return;
        }
        await transcribeAndSendAudio(audioBlob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setMicStatusNote('Recording live microphone audio... Click Stop & Send when finished.');
    } catch (err: any) {
      setMicStatusNote(`Microphone permission or hardware unavailable (${err?.message || 'denied'}). Use text input.`);
    }
  }

  function stopMicrophoneRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }

  async function transcribeAndSendAudio(audioBlob: Blob) {
    setIsTranscribing(true);
    setMicStatusNote('Transcribing speech with Groq whisper-large-v3-turbo...');
    try {
      const formData = new FormData();
      formData.append('file', audioBlob, 'boardroom_speech.webm');

      const storedId = typeof window !== 'undefined' ? localStorage.getItem('dv_session_id') || sessionId : sessionId;
      const res = await fetch('/api/voice/transcribe', {
        method: 'POST',
        headers: storedId ? { 'x-session-id': storedId } : {},
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.text) {
        setMicStatusNote(`Transcribed: "${data.text}"`);
        await runBoardroomTurn(data.text, addressedTo);
      } else {
        setMicStatusNote(data.error || 'Could not transcribe audio. Please use text input.');
      }
    } catch (err: any) {
      setMicStatusNote(`Transcription error: ${err?.message || 'network'}`);
    } finally {
      setIsTranscribing(false);
    }
  }

  async function handleEndMeetingAndGenerateReport() {
    handleInterruptAll();
    setGeneratingReport(true);
    setErrorBanner('');
    try {
      const storedId = typeof window !== 'undefined' ? localStorage.getItem('dv_session_id') || sessionId : sessionId;
      const res = await fetch(`/api/meetings/${encodeURIComponent(meetingId)}/report`, {
        method: 'POST',
        headers: storedId ? { 'x-session-id': storedId } : {},
      });
      const data = await res.json();
      if (res.ok && data.report) {
        setReport(data.report);
        setMeeting((prev: any) =>
          prev
            ? {
                ...prev,
                status: 'completed',
                current_stage: 'decision_report_ready',
                completed_stages: WORKFLOW_STAGE_LABELS.map((s) => s.id),
              }
            : prev
        );
        setViewMode('report');
      } else {
        setErrorBanner(data.error || 'Failed to generate final report');
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Network error generating report');
    } finally {
      setGeneratingReport(false);
    }
  }

  function formatTimer(sec: number) {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#060911] text-slate-200 flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center animate-pulse">
          <Radio className="w-5 h-5 text-blue-400" />
        </div>
        <div className="text-sm font-mono text-slate-300">Convening DecisionVerse AI Executive Boardroom...</div>
      </div>
    );
  }

  const participatingIds: ExecutiveId[] = Array.isArray(meeting?.selected_executives)
    ? meeting.selected_executives
    : ['cfo', 'cto', 'marketing', 'risk', 'operations'];
  const participatingExecutives = participatingIds.map((id) => AI_EXECUTIVES[id]).filter(Boolean);

  // Determine Active Spotlight Executive: currently speaking via voice engine > currently thinking > last agent who spoke > CFO
  const lastAgentMsg = [...messages].reverse().find((m) => m.senderType === 'agent' && m.agentId);
  const spotlightExecId: ExecutiveId =
    voiceState.activeSpeakerId ||
    thinkingAgentId ||
    (lastAgentMsg?.agentId as ExecutiveId) ||
    participatingIds[0] ||
    'cfo';
  const spotlightExec = AI_EXECUTIVES[spotlightExecId] || AI_EXECUTIVES.cfo;
  const spotlightMessage =
    messages.find((m) => m.id === voiceState.activeMessageId) ||
    [...messages].reverse().find((m) => m.agentId === spotlightExecId) ||
    lastAgentMsg;

  const completedStages: string[] = Array.isArray(meeting?.completed_stages)
    ? meeting.completed_stages
    : ['objective_aligned'];
  const intelligence = meeting?.intelligence_json || {};
  const agentStates = meeting?.agent_states_json || {};

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100 flex flex-col">
      {/* Top Boardroom Header Bar */}
      <header className="border-b border-slate-800/90 bg-[#0A0F1D]/95 backdrop-blur px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/dashboard"
            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800"
            title="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {meeting?.status === 'completed' ? 'REPORT READY' : 'LIVE BOARDROOM'}
              </span>
              {meeting?.sample_mode && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  RESILIENT FALLBACK MODE
                </span>
              )}
              <h1 className="text-sm sm:text-base font-semibold text-white truncate">
                {meeting?.title || 'Executive Session'}
              </h1>
            </div>
            <p className="text-xs text-slate-400 truncate mt-0.5">
              Objective: {meeting?.objective}
            </p>
          </div>
        </div>

        {/* Center/Right Telemetry & View Switcher */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div
            data-testid="meeting-timer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-slate-200"
          >
            <Clock className="w-3.5 h-3.5 text-blue-400" />
            <span>{formatTimer(elapsedSeconds)}</span>
            <span className="text-slate-600">|</span>
            <span>
              Round {meeting?.round_count || 0}/{meeting?.max_rounds || 8}
            </span>
          </div>

          <div className="flex items-center rounded-lg bg-slate-900 p-0.5 border border-slate-800 text-xs">
            <button
              onClick={() => setViewMode('boardroom')}
              data-testid="view-boardroom-btn"
              className={`px-3 py-1 rounded-md font-medium transition-all ${
                viewMode === 'boardroom' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Live Boardroom
            </button>
            <button
              onClick={() => {
                if (report) {
                  setViewMode('report');
                } else {
                  void handleEndMeetingAndGenerateReport();
                }
              }}
              data-testid="view-report-btn"
              className={`px-3 py-1 rounded-md font-medium transition-all ${
                viewMode === 'report' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {report ? 'Decision Report' : generatingReport ? 'Synthesizing...' : 'Generate Report'}
            </button>
          </div>

          <button
            onClick={handleEndMeetingAndGenerateReport}
            disabled={generatingReport}
            data-testid="end-meeting-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600/20 hover:bg-rose-600 hover:text-white text-rose-300 border border-rose-500/40 transition-all"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            {generatingReport ? 'Concluding...' : 'End Meeting & Report'}
          </button>
        </div>
      </header>

      {errorBanner && (
        <div className="px-6 py-2.5 bg-rose-500/15 border-b border-rose-500/30 text-xs text-rose-200 flex items-center justify-between">
          <span>{errorBanner}</span>
          <button onClick={() => setErrorBanner('')} className="underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW 1: FINAL DECISION REPORT VIEW */}
      {viewMode === 'report' && report ? (
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-emerald-400">
                  FINAL EXECUTIVE BOARD DECISION REPORT • {report.confidence_level}
                </div>
                <h2 className="text-2xl font-semibold text-white mt-1">{meeting?.title}</h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">Objective: {meeting?.objective}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={() => setViewMode('boardroom')}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  Return to Boardroom
                </button>
                <button
                  onClick={() =>
                    downloadDecisionReportPdf({
                      meetingTitle: meeting?.title || 'Executive Decision',
                      meetingObjective: meeting?.objective || '',
                      report,
                    })
                  }
                  data-testid="download-pdf-report-btn"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg"
                >
                  <Download className="w-4 h-4" />
                  Download Official PDF Report
                </button>
              </div>
            </div>

            {/* Executive Summary & Final Recommendation */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 p-5 rounded-xl bg-[#0E1629] border border-slate-800 space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-blue-400">1. Executive Summary</h3>
                <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                  {report.executive_summary}
                </p>
              </div>
              <div className="lg:col-span-5 p-5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-emerald-400">
                  2. Final Boardroom Recommendation
                </h3>
                <p className="text-sm text-emerald-100 leading-relaxed">{report.final_recommendation}</p>
              </div>
            </div>

            {/* Business Problem & Key Findings */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-5 rounded-xl bg-[#0E1629] border border-slate-800 space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400">
                  3. Business Problem & Context
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{report.business_problem}</p>
              </div>
              <div className="p-5 rounded-xl bg-[#0E1629] border border-slate-800 space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400">
                  4. Key Verified Findings
                </h3>
                <ul className="space-y-2 text-xs sm:text-sm text-slate-200">
                  {(report.key_findings || []).map((f: string, idx: number) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Individual Executive Perspectives */}
            <div>
              <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">
                5. Individual AI Executive Perspectives
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                {(report.executive_perspectives || []).map((p: any, idx: number) => {
                  const ex = AI_EXECUTIVES[p.agentId as ExecutiveId] || AI_EXECUTIVES.cfo;
                  return (
                    <div key={idx} className="p-4 rounded-xl bg-[#0E1629] border border-slate-800 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2.5 mb-2">
                          <img src={ex.avatarUrl} alt={p.name} className="w-9 h-9 rounded-lg object-cover" />
                          <div>
                            <div className="text-xs font-semibold text-white">{p.name}</div>
                            <div className="text-[10px] text-slate-400">{p.title}</div>
                          </div>
                        </div>
                        <div className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30 inline-block mb-2">
                          {p.verdict}
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{p.summary}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Agreements vs Disagreements */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-5 rounded-xl bg-[#0E1629] border border-slate-800">
                <h3 className="text-xs font-mono uppercase tracking-wider text-emerald-400 mb-3">
                  6. Areas of Executive Consensus
                </h3>
                <ul className="space-y-2 text-xs text-slate-200">
                  {(report.agreements || []).map((a: string, i: number) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-emerald-400 font-bold">+</span>
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-5 rounded-xl bg-[#0E1629] border border-slate-800">
                <h3 className="text-xs font-mono uppercase tracking-wider text-amber-400 mb-3">
                  7. Debated Tensions & Disagreements
                </h3>
                <ul className="space-y-2 text-xs text-slate-200">
                  {(report.disagreements || []).map((d: string, i: number) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-amber-400 font-bold">!</span>
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Risks & 30-60-90 Day Action Plan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-5 rounded-xl bg-[#0E1629] border border-slate-800">
                <h3 className="text-xs font-mono uppercase tracking-wider text-rose-400 mb-3">
                  8. Risks, Uncertainties & Guardrails
                </h3>
                <div className="space-y-3">
                  {(report.risks_and_uncertainties || []).map((r: any, i: number) => (
                    <div key={i} className="p-3 rounded-lg bg-slate-900/90 border border-slate-800 text-xs">
                      <div className="font-semibold text-rose-300">
                        [{r.impact || 'High'}] {r.risk}
                      </div>
                      <div className="text-slate-300 mt-1">Mitigation: {r.mitigation}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5 rounded-xl bg-[#0E1629] border border-slate-800">
                <h3 className="text-xs font-mono uppercase tracking-wider text-blue-400 mb-3">
                  9. Actionable 30-60-90 Day Execution Plan
                </h3>
                <div className="space-y-3">
                  {(report.actionable_next_steps || []).map((s: any, i: number) => (
                    <div key={i} className="p-3 rounded-lg bg-slate-900/90 border border-slate-800 text-xs">
                      <div className="flex items-center justify-between font-mono text-blue-300">
                        <span>{s.phase}</span>
                        <span>{s.owner}</span>
                      </div>
                      <div className="text-white font-medium mt-1">{s.milestone}</div>
                      <div className="text-slate-400 mt-0.5">Target KPI: {s.kpi}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Supporting Citations & Fiduciary Disclaimer */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400 space-y-2">
              <div className="font-semibold text-slate-300">Human Decision Governance Notice</div>
              <p>{report.disclaimer}</p>
            </div>
          </div>
        </main>
      ) : (
        /* VIEW 2: LIVE VIRTUAL BOARDROOM INTERFACE */
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT / CENTER COLUMN (8 Cols): Active Speaker Spotlight + 5 Executive Tiles + Voice & Input Bar */}
          <div className="lg:col-span-8 flex flex-col justify-between p-4 sm:p-6 border-b lg:border-b-0 lg:border-r border-slate-800/90 space-y-4">
            {/* Workflow Stage Progress Bar (Derived strictly from completed workflow stages) */}
            <div className="rounded-xl border border-slate-800/90 bg-[#0B101D] p-3">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-2">
                <span>AUTONOMOUS WORKFLOW STAGES</span>
                <span className="text-blue-300">
                  {completedStages.length} of {WORKFLOW_STAGE_LABELS.length} Stages Completed
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-7 gap-1.5">
                {WORKFLOW_STAGE_LABELS.map((stage) => {
                  const done = completedStages.includes(stage.id);
                  const isCurrent = meeting?.current_stage === stage.id;
                  return (
                    <div
                      key={stage.id}
                      className={`px-2 py-1.5 rounded text-[10px] font-medium truncate border ${
                        done
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : isCurrent
                          ? 'bg-blue-500/20 text-blue-200 border-blue-500/50 animate-pulse'
                          : 'bg-slate-900/60 text-slate-500 border-slate-800'
                      }`}
                      title={stage.label}
                    >
                      {done ? '✓ ' : ''}
                      {stage.label}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Large Active Speaker Stage View */}
            <div
              data-testid="active-speaker-stage"
              className="relative rounded-2xl border border-slate-800 bg-gradient-to-b from-[#0E1628] to-[#080C16] p-5 sm:p-6 shadow-2xl flex flex-col justify-between min-h-[260px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border ${
                      voiceState.isPlaying
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : isTurnRunning
                        ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                        : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    {voiceState.isPlaying ? (
                      <>
                        <span className="w-1 h-3 bg-emerald-400 rounded-full animate-voice-bar-1" />
                        <span className="w-1 h-3 bg-emerald-400 rounded-full animate-voice-bar-2" />
                        <span className="w-1 h-3 bg-emerald-400 rounded-full animate-voice-bar-3" />
                        <span>SPEAKING LIVE ({voiceState.ttsProvider === 'groq_orpheus' ? 'Groq Orpheus' : 'Browser TTS'})</span>
                      </>
                    ) : isTurnRunning ? (
                      <>
                        <Sparkles className="w-3.5 h-3.5 animate-spin text-blue-400" />
                        <span>{thinkingStatus || 'EXECUTIVES DELIBERATING'}</span>
                      </>
                    ) : (
                      <span>FLOOR OPEN — SPEAK OR ADDRESS AN EXECUTIVE</span>
                    )}
                  </span>
                </div>

                {moderatorNote && (
                  <div className="text-[11px] text-slate-400 font-mono truncate max-w-md">
                    {moderatorNote}
                  </div>
                )}
              </div>

              {/* Active Executive Portrait + Statement */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 my-auto">
                <div className="relative shrink-0">
                  <img
                    src={spotlightExec.avatarUrl}
                    alt={spotlightExec.name}
                    className={`w-24 h-24 sm:w-32 sm:h-32 rounded-2xl object-cover border-2 transition-all ${
                      voiceState.activeSpeakerId === spotlightExec.id
                        ? 'ring-4 ring-emerald-500/30 scale-[1.02]'
                        : ''
                    }`}
                    style={{ borderColor: spotlightExec.accentColor }}
                  />
                  <div
                    className="absolute -bottom-2 left-2 right-2 px-2 py-0.5 rounded bg-slate-950/90 border border-slate-700 text-center text-[10px] font-mono text-slate-200 truncate"
                  >
                    {spotlightExec.shortTitle} • {spotlightExec.orpheusVoice}
                  </div>
                </div>

                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-semibold text-white">{spotlightExec.name}</h2>
                    <span className={`text-xs px-2.5 py-0.5 rounded border ${spotlightExec.badgeColor}`}>
                      {spotlightExec.title}
                    </span>
                    {agentStates[spotlightExec.id]?.stance && (
                      <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                        Stance: {agentStates[spotlightExec.id].stance} ({agentStates[spotlightExec.id].confidence}% conf)
                      </span>
                    )}
                  </div>

                  <p
                    data-testid="active-speaker-quote"
                    className="text-sm sm:text-base text-slate-100 leading-relaxed"
                  >
                    {spotlightMessage?.content ||
                      `Ready to evaluate "${meeting?.title}". Click "Run Next Deliberation Round", use your microphone, or ask a specific question below.`}
                  </p>

                  {spotlightMessage?.citations && spotlightMessage.citations.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {spotlightMessage.citations.slice(0, 2).map((cit: any, idx: number) => (
                        <a
                          key={idx}
                          href={cit.url.startsWith('http') ? cit.url : '#research'}
                          target={cit.url.startsWith('http') ? '_blank' : undefined}
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-mono px-2.5 py-1 rounded bg-slate-900/90 border border-slate-800 text-cyan-300 hover:border-cyan-500/50"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span className="truncate max-w-[220px]">{cit.title}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 5 Participant Executive Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {participatingExecutives.map((exec) => {
                const isSpeaking = voiceState.activeSpeakerId === exec.id;
                const isThinking = thinkingAgentId === exec.id;
                const isAddressed = addressedTo === exec.id;
                const st = agentStates[exec.id];

                return (
                  <div
                    key={exec.id}
                    onClick={() => setAddressedTo(isAddressed ? 'all' : exec.id)}
                    data-testid={`participant-tile-${exec.id}`}
                    className={`cursor-pointer rounded-xl border p-3 transition-all flex flex-col justify-between ${
                      isSpeaking
                        ? 'bg-[#121D35] border-emerald-500 ring-2 ring-emerald-500/30'
                        : isThinking
                        ? 'bg-[#111A30] border-blue-500 animate-pulse'
                        : isAddressed
                        ? 'bg-[#10182C] border-blue-400'
                        : 'bg-[#0B101D] border-slate-800/90 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <div className="relative shrink-0">
                          <img
                            src={exec.avatarUrl}
                            alt={exec.name}
                            className="w-11 h-11 rounded-lg object-cover border border-slate-700"
                          />
                          {isSpeaking && (
                            <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-slate-950 animate-ping" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{exec.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">{exec.shortTitle}</div>
                        </div>
                      </div>

                      {st?.keyThesis && (
                        <p className="mt-2 text-[11px] text-slate-300 line-clamp-2 leading-snug">
                          {st.keyThesis}
                        </p>
                      )}
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono">
                      <span className={isSpeaking ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                        {isSpeaking ? 'SPEAKING' : isThinking ? 'RESEARCHING...' : st?.stance?.toUpperCase() || 'READY'}
                      </span>
                      <span className="text-blue-400">
                        {isAddressed ? '@Addressed' : 'Click to @'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Boardroom Control Console (Mic, Mute, Push-to-Talk, Interrupt, Address Agent, Text Input) */}
            <div className="rounded-2xl border border-slate-800 bg-[#0B101D] p-4 space-y-3">
              {/* Voice Controls Row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Microphone Record / Stop */}
                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={startMicrophoneRecording}
                      disabled={isTranscribing || micMuted}
                      data-testid="mic-record-btn"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white transition-all"
                    >
                      <Mic className="w-4 h-4" />
                      {isTranscribing ? 'Transcribing...' : 'Speak (Mic / Push-to-Talk)'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopMicrophoneRecording}
                      data-testid="mic-stop-btn"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white animate-pulse"
                    >
                      <Square className="w-3.5 h-3.5 fill-white" />
                      Stop & Transcribe (Whisper v3)
                    </button>
                  )}

                  {/* Mute / Unmute Mic */}
                  <button
                    type="button"
                    onClick={() => setMicMuted((m) => !m)}
                    data-testid="mic-mute-toggle-btn"
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-all ${
                      micMuted
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-emerald-400" />}
                    {micMuted ? 'Mic Muted' : 'Mic Live'}
                  </button>

                  {/* Toggle Agent Voice Audio (Orpheus / Browser TTS / Text-Only) */}
                  <button
                    type="button"
                    onClick={() => voiceControllerRef.current?.setVoiceEnabled(!voiceState.voiceEnabled)}
                    data-testid="toggle-voice-audio-btn"
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-all ${
                      voiceState.voiceEnabled
                        ? 'bg-slate-900 text-emerald-300 border-slate-800'
                        : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    {voiceState.voiceEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    {voiceState.voiceEnabled ? 'AI Voices On' : 'Text-Only Mode'}
                  </button>

                  {/* Interrupt Speaking Agent */}
                  <button
                    type="button"
                    onClick={handleInterruptAll}
                    data-testid="interrupt-speaker-btn"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-all"
                  >
                    <Square className="w-3 h-3 fill-amber-300" />
                    Interrupt Speaker
                  </button>
                </div>

                {/* Trigger Autonomous Next Round Button */}
                <button
                  type="button"
                  onClick={() =>
                    runBoardroomTurn(
                      'Continue the executive debate: challenge the weakest assumption on the table and refine our numbers.',
                      'all'
                    )
                  }
                  disabled={isTurnRunning}
                  data-testid="next-round-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isTurnRunning ? 'Round in Progress...' : 'Run Autonomous Debate Round'}
                </button>
              </div>

              {micStatusNote && (
                <div className="text-[11px] font-mono text-cyan-300 px-1">{micStatusNote}</div>
              )}

              {/* Address Specific Executive + Text Input Form */}
              <form onSubmit={handleSendText} className="flex flex-col sm:flex-row gap-2">
                <select
                  value={addressedTo}
                  onChange={(e) => setAddressedTo(e.target.value as ExecutiveId | 'all')}
                  data-testid="address-executive-select"
                  className="px-3 py-2.5 rounded-xl bg-[#070B14] border border-slate-800 text-xs text-slate-200 font-medium focus:outline-none focus:border-blue-500"
                >
                  <option value="all">Address: Full Board (Moderator Routes)</option>
                  {participatingExecutives.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      Address: @{ex.name} ({ex.shortTitle})
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  data-testid="boardroom-text-input"
                  placeholder="Ask a question, challenge an executive's numbers, or introduce a new constraint..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#070B14] border border-slate-800 text-xs sm:text-sm text-white focus:outline-none focus:border-blue-500"
                />

                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  data-testid="boardroom-send-btn"
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </form>
            </div>
          </div>

          {/* RIGHT COLUMN (4 Cols): Live Transcript, Research & Tool Citations Panel, Decision Intelligence Panel */}
          <div className="lg:col-span-4 flex flex-col bg-[#080C16] h-[640px] lg:h-[calc(100vh-65px)]">
            {/* Panel Switcher Tabs */}
            <div className="grid grid-cols-3 border-b border-slate-800 bg-[#0A0F1D] text-xs font-medium">
              <button
                onClick={() => setRightTab('transcript')}
                data-testid="panel-tab-transcript"
                className={`py-3 flex items-center justify-center gap-1.5 border-b-2 transition-all ${
                  rightTab === 'transcript'
                    ? 'border-blue-500 text-white bg-slate-900/50'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Transcript ({messages.length})</span>
              </button>
              <button
                onClick={() => setRightTab('research')}
                data-testid="panel-tab-research"
                className={`py-3 flex items-center justify-center gap-1.5 border-b-2 transition-all ${
                  rightTab === 'research'
                    ? 'border-emerald-500 text-white bg-slate-900/50'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>Research ({toolCalls.length})</span>
              </button>
              <button
                onClick={() => setRightTab('intelligence')}
                data-testid="panel-tab-intelligence"
                className={`py-3 flex items-center justify-center gap-1.5 border-b-2 transition-all ${
                  rightTab === 'intelligence'
                    ? 'border-amber-500 text-white bg-slate-900/50'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Intelligence</span>
              </button>
            </div>

            {/* Panel Content Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {/* 1. LIVE TRANSCRIPT PANEL */}
              {rightTab === 'transcript' && (
                <>
                  {messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400 space-y-3">
                      <p>No statements recorded yet.</p>
                      <button
                        onClick={() =>
                          runBoardroomTurn(
                            'Please begin Round 1: analyze our business challenge, execute your verification tools, and present your opening recommendations.',
                            'all'
                          )
                        }
                        className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium"
                      >
                        Start Round 1 Deliberation
                      </button>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isUser = msg.senderType === 'user';
                      const exec = msg.agentId ? AI_EXECUTIVES[msg.agentId as ExecutiveId] : null;
                      const isCurrentlyPlaying = voiceState.activeMessageId === msg.id;

                      return (
                        <div
                          key={msg.id}
                          data-testid="transcript-message-item"
                          className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                            isUser
                              ? 'bg-blue-950/30 border-blue-500/40 ml-4'
                              : isCurrentlyPlaying
                              ? 'bg-[#111C35] border-emerald-500/60'
                              : 'bg-[#0C1323] border-slate-800/90'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {exec && (
                                <img
                                  src={exec.avatarUrl}
                                  alt={exec.name}
                                  className="w-6 h-6 rounded-full object-cover"
                                />
                              )}
                              <span className="font-semibold text-white">{msg.senderName}</span>
                              <span className="text-[10px] text-slate-400">{msg.senderRole}</span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-500">
                              {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''}
                            </span>
                          </div>

                          <p className="text-slate-200 leading-relaxed">{msg.content}</p>

                          {!isUser && (
                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-900 text-slate-400">
                                Round {msg.roundNumber} • {msg.stance}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  voiceControllerRef.current?.interruptAll();
                                  voiceControllerRef.current?.enqueue({
                                    id: msg.id,
                                    agentId: (msg.agentId as ExecutiveId) || 'cfo',
                                    text: msg.content,
                                  });
                                }}
                                className="text-[11px] font-mono text-blue-400 hover:underline flex items-center gap-1"
                              >
                                <Volume2 className="w-3 h-3" />
                                Replay Voice
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={transcriptEndRef} />
                </>
              )}

              {/* 2. RESEARCH & TOOL EXECUTION PANEL */}
              {rightTab === 'research' && (
                <div className="space-y-4">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 mb-2">
                      Executed Agent Tools ({toolCalls.length})
                    </div>
                    {toolCalls.length === 0 ? (
                      <div className="text-xs text-slate-400 p-4 rounded-xl border border-slate-800 bg-[#0C1323]">
                        Tool calls will appear here in real time as executives run Tavily searches, document audits, and
                        financial calculations.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {toolCalls.map((tc) => (
                          <div
                            key={tc.id}
                            data-testid="research-tool-item"
                            className="p-3 rounded-xl border border-slate-800 bg-[#0C1323] text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between font-mono text-[11px]">
                              <span className="text-cyan-300 font-semibold flex items-center gap-1">
                                <Terminal className="w-3.5 h-3.5" />
                                {tc.tool_name}
                              </span>
                              <span className="text-slate-400">{tc.agent_name}</span>
                            </div>
                            {tc.output_json?.formattedResult && (
                              <div className="p-2 rounded bg-emerald-950/30 border border-emerald-500/30 text-emerald-200 font-mono text-[11px]">
                                {tc.output_json.label}: <strong>{tc.output_json.formattedResult}</strong> (
                                {tc.input_json?.expression})
                              </div>
                            )}
                            {tc.output_json?.answerSummary && (
                              <p className="text-slate-300 text-[11px] leading-relaxed">
                                {tc.output_json.answerSummary}
                              </p>
                            )}
                            {tc.output_json?.findings && (
                              <p className="text-slate-300 text-[11px]">
                                Audited {tc.output_json.documentsAnalyzed} uploaded document(s) for metrics & assumptions.
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-blue-400 mb-2">
                      Verified Evidence & Source Links ({researchSources.length})
                    </div>
                    <div className="space-y-2">
                      {researchSources.map((src) => (
                        <div
                          key={src.id}
                          className="p-3 rounded-xl border border-slate-800 bg-[#0C1323] text-xs space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-white">{src.title}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 uppercase">
                              {src.source_type}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 line-clamp-3">{src.snippet}</p>
                          {src.url?.startsWith('http') && (
                            <a
                              href={src.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-mono text-blue-400 hover:underline pt-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span className="truncate max-w-[260px]">{src.url}</span>
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 3. MEETING INTELLIGENCE PANEL */}
              {rightTab === 'intelligence' && (
                <div className="space-y-4 text-xs">
                  {intelligence.clarifyingQuestionForUser && (
                    <div className="p-3.5 rounded-xl bg-blue-950/30 border border-blue-500/40 space-y-1">
                      <div className="text-[10px] font-mono uppercase text-blue-300">
                        Board Clarifying Question for You
                      </div>
                      <p className="text-slate-100 font-medium">{intelligence.clarifyingQuestionForUser}</p>
                    </div>
                  )}

                  <div>
                    <div className="text-[11px] font-mono uppercase text-emerald-400 mb-2">
                      Alternative Strategies Modeled
                    </div>
                    <div className="space-y-2">
                      {(intelligence.alternativeStrategies || []).map((alt: any, i: number) => (
                        <div key={i} className="p-3 rounded-xl border border-slate-800 bg-[#0C1323] space-y-1">
                          <div className="font-semibold text-white">{alt.title}</div>
                          <div className="text-[11px] text-emerald-300">+ Pros: {alt.pros}</div>
                          <div className="text-[11px] text-amber-300">- Cons: {alt.cons}</div>
                          <div className="text-[10px] font-mono text-slate-400">Champion: {alt.champion}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-mono uppercase text-amber-400 mb-2">
                      Challenged Assumptions & Trade-Offs
                    </div>
                    <ul className="space-y-1.5 text-slate-300">
                      {(intelligence.assumptionsAndUncertainties || []).map((a: string, i: number) => (
                        <li key={i} className="p-2.5 rounded-lg bg-[#0C1323] border border-slate-800">
                          • {a}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <div className="text-[11px] font-mono uppercase text-rose-400 mb-2">
                      Risks & Mitigation Strategies
                    </div>
                    <div className="space-y-2">
                      {(intelligence.risksAndMitigations || []).map((r: any, i: number) => (
                        <div key={i} className="p-2.5 rounded-lg bg-[#0C1323] border border-slate-800">
                          <div className="font-semibold text-rose-300">
                            [{r.severity}] {r.risk}
                          </div>
                          <div className="text-slate-300 mt-0.5">Mitigation: {r.mitigation}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-mono uppercase text-cyan-400 mb-2">
                      Emerging Action Items
                    </div>
                    <div className="space-y-1.5">
                      {(intelligence.actionItems || []).map((act: any, i: number) => (
                        <div key={i} className="p-2.5 rounded-lg bg-[#0C1323] border border-slate-800">
                          <div className="flex justify-between font-mono text-[10px] text-cyan-300">
                            <span>{act.owner}</span>
                            <span>{act.timeline}</span>
                          </div>
                          <div className="text-slate-200 mt-0.5">{act.action}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
