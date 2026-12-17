import { AI_EXECUTIVES, ExecutiveId } from './executives';

export interface VoiceQueueItem {
  id: string;
  agentId: ExecutiveId;
  text: string;
  voice?: string;
}

export type VoiceEngineState = {
  activeSpeakerId: ExecutiveId | null;
  activeMessageId: string | null;
  queueLength: number;
  isPlaying: boolean;
  ttsProvider: 'groq_orpheus' | 'browser_speech' | 'text_only' | 'idle';
  voiceEnabled: boolean;
};

export class BoardroomVoiceController {
  private queue: VoiceQueueItem[] = [];
  private currentAudio: HTMLAudioElement | null = null;
  private currentObjectUrl: string | null = null;
  private currentFetchAbort: AbortController | null = null;
  private isProcessing = false;
  private voiceEnabled = true;
  private preferBrowserFallback = false;
  private sessionId = '';
  private onChange: (state: VoiceEngineState) => void;
  private activeSpeakerId: ExecutiveId | null = null;
  private activeMessageId: string | null = null;
  private ttsProvider: VoiceEngineState['ttsProvider'] = 'idle';

  constructor(onChange: (state: VoiceEngineState) => void, sessionId: string = '') {
    this.onChange = onChange;
    this.sessionId = sessionId;
  }

  public setSessionId(sessionId: string) {
    this.sessionId = sessionId;
  }

  public setVoiceEnabled(enabled: boolean) {
    this.voiceEnabled = enabled;
    if (!enabled) {
      this.interruptAll();
    } else {
      this.emitState();
    }
  }

  public setPreferBrowserFallback(prefer: boolean) {
    this.preferBrowserFallback = prefer;
  }

  public enqueue(item: VoiceQueueItem) {
    if (!this.voiceEnabled) {
      this.ttsProvider = 'text_only';
      this.emitState();
      return;
    }
    this.queue.push(item);
    this.emitState();
    if (!this.isProcessing) {
      void this.processNext();
    }
  }

  /**
   * Immediately halts current audio playback, cancels any in-flight TTS requests,
   * clears the pending voice queue, and resets active speaker indicators.
   */
  public interruptAll() {
    this.queue = [];
    if (this.currentFetchAbort) {
      try {
        this.currentFetchAbort.abort();
      } catch {}
      this.currentFetchAbort = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.src = '';
      } catch {}
      this.currentAudio = null;
    }
    if (this.currentObjectUrl) {
      try {
        URL.revokeObjectURL(this.currentObjectUrl);
      } catch {}
      this.currentObjectUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    this.isProcessing = false;
    this.activeSpeakerId = null;
    this.activeMessageId = null;
    this.ttsProvider = this.voiceEnabled ? 'idle' : 'text_only';
    this.emitState();
  }

  private async processNext(): Promise<void> {
    if (!this.voiceEnabled || this.queue.length === 0) {
      this.isProcessing = false;
      this.activeSpeakerId = null;
      this.activeMessageId = null;
      this.ttsProvider = this.voiceEnabled ? 'idle' : 'text_only';
      this.emitState();
      return;
    }

    this.isProcessing = true;
    const item = this.queue.shift()!;
    this.activeSpeakerId = item.agentId;
    this.activeMessageId = item.id;
    this.emitState();

    const exec = AI_EXECUTIVES[item.agentId] || AI_EXECUTIVES.cfo;
    let playedViaOrpheus = false;

    if (!this.preferBrowserFallback) {
      try {
        const abortController = new AbortController();
        this.currentFetchAbort = abortController;

        const res = await fetch('/api/voice/synthesize', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-session-id': this.sessionId,
          },
          body: JSON.stringify({
            agentId: item.agentId,
            voice: item.voice || exec.orpheusVoice,
            text: item.text,
          }),
          signal: abortController.signal,
        });

        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('audio')) {
          const blob = await res.blob();
          if (blob.size > 100 && this.isProcessing) {
            this.ttsProvider = 'groq_orpheus';
            this.emitState();
            await this.playAudioBlob(blob);
            playedViaOrpheus = true;
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
      } finally {
        this.currentFetchAbort = null;
      }
    }

    if (!playedViaOrpheus && this.isProcessing && this.voiceEnabled) {
      this.ttsProvider = 'browser_speech';
      this.emitState();
      await this.playBrowserSpeechSynthesis(item.text, exec.browserVoiceGender, exec.browserPitch, exec.browserRate);
    }

    if (this.isProcessing) {
      await this.processNext();
    }
  }

  private playAudioBlob(blob: Blob): Promise<void> {
    return new Promise((resolve) => {
      if (!this.isProcessing || typeof window === 'undefined') {
        resolve();
        return;
      }
      const url = URL.createObjectURL(blob);
      this.currentObjectUrl = url;
      const audio = new Audio(url);
      this.currentAudio = audio;

      const cleanup = () => {
        if (this.currentObjectUrl === url) {
          try {
            URL.revokeObjectURL(url);
          } catch {}
          this.currentObjectUrl = null;
        }
        if (this.currentAudio === audio) {
          this.currentAudio = null;
        }
        resolve();
      };

      audio.onended = cleanup;
      audio.onerror = cleanup;
      audio.play().catch(() => {
        cleanup();
      });
    });
  }

  private playBrowserSpeechSynthesis(
    text: string,
    gender: 'female' | 'male',
    pitch: number,
    rate: number
  ): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !this.isProcessing) {
        // Brief simulated speaking pulse when browser SpeechSynthesis is unavailable (e.g., headless CI)
        setTimeout(resolve, 600);
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text.slice(0, 650));
        utterance.pitch = pitch;
        utterance.rate = rate;

        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          const match = voices.find((v) =>
            gender === 'female'
              ? /samantha|victoria|karen|zira|google us english|female/i.test(v.name)
              : /alex|daniel|david|fred|guy|male/i.test(v.name)
          );
          if (match) utterance.voice = match;
        }

        const safetyTimer = setTimeout(() => {
          resolve();
        }, 18000);

        utterance.onend = () => {
          clearTimeout(safetyTimer);
          resolve();
        };
        utterance.onerror = () => {
          clearTimeout(safetyTimer);
          resolve();
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        resolve();
      }
    });
  }

  private emitState() {
    this.onChange({
      activeSpeakerId: this.activeSpeakerId,
      activeMessageId: this.activeMessageId,
      queueLength: this.queue.length,
      isPlaying: Boolean(this.activeSpeakerId),
      ttsProvider: this.ttsProvider,
      voiceEnabled: this.voiceEnabled,
    });
  }
}
