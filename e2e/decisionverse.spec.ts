import { test, expect } from '@playwright/test';

test.describe('DecisionVerse End-to-End Live Boardroom & API Verification', () => {
  test('1. Health endpoint, Groq Orpheus TTS synthesis, and Groq Whisper STT verification', async ({
    request,
  }) => {
    // 1. Check /api/health
    const healthRes = await request.get('/api/health');
    expect(healthRes.ok()).toBeTruthy();
    const health = await healthRes.json();
    expect(health.status).toBe('ok');
    expect(health.database).toContain('Neon PostgreSQL');
    expect(health.providers.groqConfigured).toBe(true);
    expect(health.providers.tavilyConfigured).toBe(true);

    // 2. Synthesize real WAV audio from Groq Orpheus (Sarah Chen - autumn voice)
    const ttsRes = await request.post('/api/voice/synthesize', {
      data: {
        agentId: 'cfo',
        voice: 'autumn',
        text: 'Our cash runway is 22 months and we recommend a stage-gated enterprise pilot.',
      },
    });
    expect(ttsRes.ok()).toBeTruthy();
    expect(ttsRes.headers()['content-type']).toContain('audio/wav');
    const wavBuffer = await ttsRes.body();
    expect(wavBuffer.byteLength).toBeGreaterThan(10000);

    // 3. Feed that real WAV audio into /api/voice/transcribe (Groq whisper-large-v3-turbo)
    const sttRes = await request.post('/api/voice/transcribe', {
      multipart: {
        file: {
          name: 'executive_speech.wav',
          mimeType: 'audio/wav',
          buffer: wavBuffer,
        },
      },
    });
    expect(sttRes.ok()).toBeTruthy();
    const sttJson = await sttRes.json();
    expect(sttJson.provider).toBe('groq_whisper');
    expect(sttJson.text.toLowerCase()).toContain('runway');
  });

  test('2. Full User Journey: Landing Page -> Dashboard Setup -> Live Boardroom Debate -> Research Panel -> Final Decision Report & PDF', async ({
    page,
  }) => {
    // 1. Landing Page
    await page.goto('/');
    await expect(
      page.getByRole('heading', {
        name: /Stress-test critical business decisions with an autonomous AI C-Suite/i,
      })
    ).toBeVisible();

    // Navigate to Dashboard Setup
    await page.getByTestId('hero-start-meeting-btn').click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Verify Dashboard Tabs & Scenario Selection
    await expect(page.getByTestId('setup-title-input')).toBeVisible();
    await page.getByTestId('scenario-preset-ai-infra-margin-crisis').click();
    await expect(page.getByTestId('setup-title-input')).toHaveValue(
      /Mitigate GenAI Inference Cost Surge/i
    );

    // Launch Live Boardroom Meeting
    await page.getByTestId('launch-boardroom-submit-btn').click();
    await expect(page).toHaveURL(/\/meeting\/mtg_/);

    // 3. Verify Live Virtual Boardroom UI Elements
    await expect(page.getByTestId('active-speaker-stage')).toBeVisible();
    await expect(page.getByTestId('meeting-timer')).toBeVisible();
    await expect(page.getByTestId('participant-tile-cfo')).toBeVisible();
    await expect(page.getByTestId('participant-tile-cto')).toBeVisible();
    await expect(page.getByTestId('participant-tile-marketing')).toBeVisible();
    await expect(page.getByTestId('participant-tile-risk')).toBeVisible();
    await expect(page.getByTestId('participant-tile-operations')).toBeVisible();

    // Wait for Round 1 agent messages to stream into the transcript
    await expect(page.getByTestId('transcript-message-item').first()).toBeVisible({
      timeout: 45_000,
    });

    // 4. Test Interrupt Speaker Button & Address Specific Agent (@Sarah Chen CFO)
    await page.getByTestId('interrupt-speaker-btn').click();
    await page.getByTestId('address-executive-select').selectOption('cfo');
    await page
      .getByTestId('boardroom-text-input')
      .fill('Sarah, what gross margin target should we enforce before hiring more engineers?');
    await page.getByTestId('boardroom-send-btn').click();

    // Check Research Panel has real executed tool calls
    await page.getByTestId('panel-tab-research').click();
    await expect(page.getByTestId('research-tool-item').first()).toBeVisible({
      timeout: 35_000,
    });

    // Check Intelligence Panel
    await page.getByTestId('panel-tab-intelligence').click();
    await expect(page.getByText(/Alternative Strategies Modeled/i)).toBeVisible();

    // 5. End Meeting & Generate Final Decision Report
    await page.getByTestId('end-meeting-btn').click();
    await expect(page.getByTestId('download-pdf-report-btn')).toBeVisible({
      timeout: 45_000,
    });
    await expect(page.getByText(/1\. Executive Summary/i)).toBeVisible();
    await expect(page.getByText(/2\. Final Boardroom Recommendation/i)).toBeVisible();
  });
});
