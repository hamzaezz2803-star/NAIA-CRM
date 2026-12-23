import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createSpeechTracker,
  describeMicrophoneError,
  detectSpokenLanguage,
  pickBrowserVoice,
  playElevenLabsVoice,
  primeVoicePlayback,
  toSpokenText,
  VOICE_PLAYBACK_RATE,
} from "./voice-client";

class FakeAudio {
  defaultPlaybackRate = 1;
  muted = false;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  paused = true;
  playbackRate = 1;
  preload = "";
  src = "";

  pause = vi.fn(() => {
    this.paused = true;
  });

  play = vi.fn(() => {
    this.paused = false;
    return Promise.resolve();
  });
}

// jsdom does not implement object URLs on the URL global.
const urlWithObjectUrls = URL as unknown as Record<string, unknown>;

function stubObjectUrls() {
  urlWithObjectUrls.createObjectURL = vi.fn(() => "blob:naia-voice-test");
  urlWithObjectUrls.revokeObjectURL = vi.fn();
}

describe("NAIA voice client", () => {
  afterEach(() => {
    window.__naiaCurrentAudio?.pause();
    window.__naiaCurrentAudio = undefined;
    window.__naiaPrimedAudio = undefined;
    window.__naiaVoicePrimed = undefined;
    delete urlWithObjectUrls.createObjectURL;
    delete urlWithObjectUrls.revokeObjectURL;
    vi.unstubAllGlobals();
  });

  it("does not mark playback as started before audio actually plays", async () => {
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>(() => {
          // Keep the voice request pending to prove loading is not playback.
        }),
    );
    const onStarted = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const handle = playElevenLabsVoice({
      onBlocked: vi.fn(),
      onEnded: vi.fn(),
      onStarted,
      text: "Bonjour Ali",
    });

    await Promise.resolve();

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/naia/voice",
      expect.objectContaining({
        body: JSON.stringify({ text: "Bonjour Ali" }),
        method: "POST",
      }),
    );
    expect(onStarted).not.toHaveBeenCalled();

    handle.pause();
  });

  it("primes a reusable audio element inside the user gesture", async () => {
    vi.stubGlobal("Audio", FakeAudio);

    primeVoicePlayback();

    const primed = window.__naiaPrimedAudio as unknown as FakeAudio;
    expect(primed).toBeInstanceOf(FakeAudio);
    expect(primed.muted).toBe(true);
    expect(primed.src).toContain("data:audio/wav;base64,");
    expect(primed.play).toHaveBeenCalledOnce();
    expect(window.__naiaVoicePrimed).toBe(true);

    await Promise.resolve();
    expect(primed.pause).toHaveBeenCalled();

    // A second gesture must not restart the silent clip.
    primeVoicePlayback();
    expect(primed.play).toHaveBeenCalledOnce();
  });

  it("reuses the primed element and applies the shared playback rate", async () => {
    vi.stubGlobal("Audio", FakeAudio);
    stubObjectUrls();
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        headers: {
          get: (name: string) =>
            name.toLowerCase() === "content-type" ? "audio/mpeg" : null,
        },
        blob: () =>
          Promise.resolve(new Blob(["audio-bytes"], { type: "audio/mpeg" })),
      } as unknown as Response),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onBlocked = vi.fn();
    const onStarted = vi.fn();

    primeVoicePlayback();
    const primed = window.__naiaPrimedAudio as unknown as FakeAudio;

    playElevenLabsVoice({
      onBlocked,
      onEnded: vi.fn(),
      onStarted,
      text: "Bonjour Ali",
    });

    await vi.waitFor(() => expect(onStarted).toHaveBeenCalledOnce());

    expect(window.__naiaPrimedAudio as unknown as FakeAudio).toBe(primed);
    expect(primed.src).toBe("blob:naia-voice-test");
    expect(primed.muted).toBe(false);
    expect(primed.playbackRate).toBe(VOICE_PLAYBACK_RATE);
    expect(primed.defaultPlaybackRate).toBe(VOICE_PLAYBACK_RATE);
    expect(onBlocked).not.toHaveBeenCalled();
  });

  it("ignores stale pause() calls once a newer playback took over", async () => {
    vi.stubGlobal("Audio", FakeAudio);
    stubObjectUrls();
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        headers: {
          get: (name: string) =>
            name.toLowerCase() === "content-type" ? "audio/mpeg" : null,
        },
        blob: () =>
          Promise.resolve(new Blob(["audio-bytes"], { type: "audio/mpeg" })),
      } as unknown as Response),
    );
    vi.stubGlobal("fetch", fetchMock);

    const firstEnded = vi.fn();
    const firstStarted = vi.fn();
    const firstHandle = playElevenLabsVoice({
      onBlocked: vi.fn(),
      onEnded: firstEnded,
      onStarted: firstStarted,
      text: "Premiere reponse",
    });
    await vi.waitFor(() => expect(firstStarted).toHaveBeenCalledOnce());

    const secondEnded = vi.fn();
    const secondStarted = vi.fn();
    const secondHandle = playElevenLabsVoice({
      onBlocked: vi.fn(),
      onEnded: secondEnded,
      onStarted: secondStarted,
      text: "Deuxieme reponse",
    });

    // Starting the next playback releases the first one (isSpeaking resets).
    expect(firstEnded).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(secondStarted).toHaveBeenCalledOnce());

    const shared = window.__naiaPrimedAudio as unknown as FakeAudio;
    shared.pause.mockClear();

    // A stale pause must neither stop the shared element nor unregister the
    // newer handle nor fire onEnded a second time.
    firstHandle.pause();
    expect(shared.pause).not.toHaveBeenCalled();
    expect(firstEnded).toHaveBeenCalledOnce();
    expect(secondEnded).not.toHaveBeenCalled();
    expect(window.__naiaCurrentAudio).toBe(secondHandle);

    secondHandle.pause();
    expect(secondEnded).toHaveBeenCalledOnce();
    expect(window.__naiaCurrentAudio).toBeUndefined();
  });

  it("keeps the browser fallback rate aligned with the shared playback rate", async () => {
    class FakeUtterance {
      lang = "";
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onstart: (() => void) | null = null;
      pitch = 1;
      rate = 1;
      text: string;
      volume = 1;

      constructor(text: string) {
        this.text = text;
      }
    }

    const speak = vi.fn();
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    vi.stubGlobal("speechSynthesis", { cancel: vi.fn(), speak });
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          Response.json(
            { mode: "browser", reason: "missing-elevenlabs-config" },
            { status: 503 },
          ),
        ),
      ),
    );
    const onBlocked = vi.fn();

    playElevenLabsVoice({
      onBlocked,
      onEnded: vi.fn(),
      onStarted: vi.fn(),
      text: "Bonjour Ali",
    });

    await vi.waitFor(() => expect(speak).toHaveBeenCalledOnce());

    const utterance = speak.mock.calls[0][0] as FakeUtterance;
    expect(utterance.rate).toBe(VOICE_PLAYBACK_RATE);
    expect(onBlocked).toHaveBeenCalledOnce();
  });
});

describe("speech tracker", () => {
  // Feeds [duration in ms, level] parts at 60 frames per second.
  const track = (...parts: [number, number][]) => {
    const step = createSpeechTracker(0);
    const events: [string, number][] = [];
    let now = 0;
    for (const [duration, level] of parts) {
      for (const end = now + duration; now < end; now += 16) {
        const event = step(level, now);
        if (event) events.push([event, now]);
        if (event === "speech-end") return events;
      }
    }
    return events;
  };

  it("ignores a mouse click and waits for the user to talk", () => {
    const events = track(
      [200, 0.001],
      [50, 0.08],
      [4000, 0.001],
      [2000, 0.05],
      [3000, 0.001],
    );
    expect(events.map(([name]) => name)).toEqual([
      "speech-start",
      "speech-end",
    ]);
    expect(events[1][1]).toBeGreaterThan(8000);
  });

  it("hears a soft voice until its end", () => {
    const events = track([500, 0.0008], [3000, 0.007], [3000, 0.0008]);
    expect(events.map(([name]) => name)).toEqual([
      "speech-start",
      "speech-end",
    ]);
    expect(events[1][1]).toBeGreaterThan(5500);
  });

  it("warns when nothing is heard", () => {
    expect(track([8000, 0.001]).map(([name]) => name)).toEqual(["no-speech"]);
  });
});

describe("NAIA native voices", () => {
  const voice = (name: string, lang: string) =>
    ({ lang, name }) as SpeechSynthesisVoice;
  const denise = voice(
    "Microsoft Denise Online (Natural) - French (France)",
    "fr-FR",
  );
  const voices = [
    voice("Microsoft Hortense - French (France)", "fr-FR"),
    voice("Microsoft Sylvie Online (Natural) - French (Canada)", "fr-CA"),
    denise,
    voice("Microsoft Aria Online (Natural) - English", "en-US"),
  ];

  it("picks the natural voice of the spoken language", () => {
    expect(pickBrowserVoice(voices, "fr")).toBe(denise);
    expect(pickBrowserVoice(voices, "en")?.name).toContain("Aria");
    expect(pickBrowserVoice(voices, "de")).toBeNull();
    const google = voice("Google français", "fr-FR");
    expect(pickBrowserVoice([voices[0], google], "fr")).toBe(google);
  });

  it("detects the language, French by default", () => {
    expect(detectSpokenLanguage("Voici les leads à relancer.")).toBe("fr");
    expect(detectSpokenLanguage("NAIA")).toBe("fr");
    expect(detectSpokenLanguage("Here is the list of your leads.")).toBe("en");
    expect(detectSpokenLanguage("مرحبا، أنا نايا")).toBe("ar");
  });

  it("removes what a voice reads badly", () => {
    expect(toSpokenText("1️⃣ **Medina** : 78 k MAD 🚀")).toBe(
      "1. Medina : 78 mille dirhams",
    );
    expect(toSpokenText("2 meetings sont fixés :\n• Atlas\n• Medina")).toBe(
      "2 meetings sont fixés.",
    );
  });

  it("speaks with the native voice without calling ElevenLabs", async () => {
    const speak = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        constructor(public text: string) {}
      },
    );
    vi.stubGlobal("speechSynthesis", {
      cancel: vi.fn(),
      getVoices: () => voices,
      speak,
    });
    vi.stubGlobal("fetch", fetchMock);

    playElevenLabsVoice({
      onBlocked: vi.fn(),
      onEnded: vi.fn(),
      onStarted: vi.fn(),
      text: "Bonjour, je suis NAIA.",
    });

    await vi.waitFor(() => expect(speak).toHaveBeenCalledOnce());
    expect(speak.mock.calls[0][0].voice).toBe(denise);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("describeMicrophoneError", () => {
  const named = (name: string) => Object.assign(new Error(name), { name });

  it("explains each microphone failure cause", () => {
    expect(describeMicrophoneError(named("NotFoundError"))).toContain(
      "Aucun micro détecté",
    );
    expect(describeMicrophoneError(named("NotAllowedError"))).toContain(
      "Accès au micro refusé",
    );
    expect(describeMicrophoneError(named("NotReadableError"))).toContain(
      "autre application",
    );
  });

  it("keeps the generic notice for unknown failures", () => {
    expect(describeMicrophoneError("boom")).toBe(
      "Microphone indisponible ou permission refusée.",
    );
  });
});
