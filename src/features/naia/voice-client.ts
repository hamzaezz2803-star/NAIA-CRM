export const VOICE_RECORDING_MAX_MS = 45000;
export const VOICE_SILENCE_STOP_MS = 2200;
// A mouse click lasts about 50 ms: only a longer sound counts as speech.
export const VOICE_SPEECH_MIN_MS = 180;
export const VOICE_SPEECH_GAP_MS = 150;
export const VOICE_NO_SPEECH_WARNING_MS = 6000;
// Speech is measured against the room noise, so a soft voice is heard too.
export const VOICE_SPEECH_MIN_LEVEL = 0.004;
export const VOICE_SPEECH_NOISE_RATIO = 2.5;
export const VOICE_MAX_NOISE_FLOOR = 0.012;
export const VOICE_MICROPHONE_CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    autoGainControl: true,
    channelCount: 1,
    echoCancellation: true,
    noiseSuppression: true,
  },
};
export const VOICE_TEXT_MAX_LENGTH = 1200;
// Shared speech speed for both ElevenLabs playback (audio.playbackRate) and
// the browser speechSynthesis fallback (utterance.rate).
export const VOICE_PLAYBACK_RATE = 1;

type SpokenLanguage = "ar" | "de" | "en" | "es" | "fr" | "it";

type VoiceSilenceDetectorOptions = {
  onLevel?: (level: number) => void;
  onNoSpeech?: () => void;
  onSilence: () => void;
  onSpeechStart?: () => void;
  stream: MediaStream;
};

type VoiceSilenceDetector = {
  stop: () => void;
};

declare global {
  interface Window {
    __naiaCurrentAudio?: VoicePlaybackHandle;
    __naiaPrimedAudio?: HTMLAudioElement;
    __naiaVoicePrimed?: boolean;
  }
}

// Tiny silent WAV (16-bit mono PCM, 8 samples). Playing it inside the user
// gesture "blesses" the reusable audio element so WebKit/Safari later allows
// programmatic playback once the ElevenLabs fetch resolves.
const SILENT_AUDIO_DATA_URL =
  "data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YRAAAAAAAAAAAAAAAAAAAAAAAAAA";

type BrowserVoicePayload = {
  code?: string;
  message?: string;
  mode?: string;
  reason?: string;
  upstreamStatus?: number;
};

export type VoicePlaybackHandle = {
  pause: () => void;
};

/**
 * Follows the sound level and tells when the user starts and stops talking.
 * Pure (time and level come in as arguments) so it can be tested.
 */
export function createSpeechTracker(startedAt: number) {
  let noiseFloor = VOICE_MAX_NOISE_FLOOR;
  let lastLoudAt = 0;
  let lastSpeechAt = 0;
  let loudSince = 0;
  let previousAt = startedAt;
  let hasSpoken = false;
  let hasWarned = false;

  return (level: number, now: number) => {
    // Falls at once with the noise, rises slowly so speech barely moves it.
    const rise = Math.min(1, (now - previousAt) / 10_000);
    noiseFloor = Math.min(
      VOICE_MAX_NOISE_FLOOR,
      level < noiseFloor
        ? Math.max(level, 0)
        : noiseFloor + (level - noiseFloor) * rise,
    );
    previousAt = now;

    const threshold = Math.max(
      VOICE_SPEECH_MIN_LEVEL,
      noiseFloor * VOICE_SPEECH_NOISE_RATIO,
    );
    if (level >= threshold) {
      if (!loudSince || now - lastLoudAt > VOICE_SPEECH_GAP_MS) loudSince = now;
      lastLoudAt = now;
      if (now - loudSince >= VOICE_SPEECH_MIN_MS) {
        lastSpeechAt = now;
        if (!hasSpoken) {
          hasSpoken = true;
          return "speech-start" as const;
        }
      }
    }
    if (hasSpoken && now - lastSpeechAt >= VOICE_SILENCE_STOP_MS) {
      return "speech-end" as const;
    }
    if (
      !hasSpoken &&
      !hasWarned &&
      now - startedAt >= VOICE_NO_SPEECH_WARNING_MS
    ) {
      hasWarned = true;
      return "no-speech" as const;
    }
    return null;
  };
}

export function createVoiceSilenceDetector({
  onLevel,
  onNoSpeech,
  onSilence,
  onSpeechStart,
  stream,
}: VoiceSilenceDetectorOptions): VoiceSilenceDetector | null {
  const AudioContextConstructor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioContextConstructor) {
    return null;
  }

  const audioContext = new AudioContextConstructor();
  if (audioContext.state === "suspended") {
    void audioContext.resume();
  }
  const analyser = audioContext.createAnalyser();
  const source = audioContext.createMediaStreamSource(stream);
  analyser.fftSize = 1024;
  const samples = new Float32Array(analyser.fftSize);
  const trackSpeech = createSpeechTracker(Date.now());
  let animationFrameId = 0;
  let isStopped = false;

  source.connect(analyser);

  const tick = () => {
    if (isStopped) return;

    analyser.getFloatTimeDomainData(samples);
    const level = getRmsLevel(samples);
    onLevel?.(level);

    const event = trackSpeech(level, Date.now());
    if (event === "speech-start") onSpeechStart?.();
    if (event === "no-speech") onNoSpeech?.();
    if (event === "speech-end") {
      onSilence();
      return;
    }

    animationFrameId = window.requestAnimationFrame(tick);
  };

  animationFrameId = window.requestAnimationFrame(tick);

  return {
    stop: () => {
      if (isStopped) return;

      isStopped = true;
      if (animationFrameId) {
        window.cancelAnimationFrame(animationFrameId);
      }
      source.disconnect();
      void audioContext.close();
    },
  };
}

function getRmsLevel(samples: Float32Array) {
  let sum = 0;

  for (const sample of samples) {
    sum += sample * sample;
  }

  return Math.sqrt(sum / samples.length);
}

const SPOKEN_LOCALES: Record<SpokenLanguage, string> = {
  ar: "ar-MA",
  de: "de-DE",
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  it: "it-IT",
};

const COMMON_WORDS: [SpokenLanguage, RegExp][] = [
  ["en", /\b(the|and|you|your|is|are|of|with|this|for)\b/g],
  ["es", /\b(el|los|las|y|que|para|con|una|está|tus)\b/g],
  ["de", /\b(der|die|das|und|ist|nicht|mit|sie|für|ein)\b/g],
  ["it", /\b(il|gli|che|per|con|sono|della|una|è|di)\b/g],
  ["fr", /\b(le|les|des|et|est|vous|pour|avec|une|je)\b/g],
];

/** Language of an answer; French unless another language clearly wins. */
export function detectSpokenLanguage(text: string): SpokenLanguage {
  if (/[\u0600-\u06ff]/.test(text)) return "ar";

  const lowerText = text.toLowerCase();
  const scores = COMMON_WORDS.map(
    ([language, words]) =>
      [language, lowerText.match(words)?.length ?? 0] as const,
  );
  const frenchScore = scores.find(([language]) => language === "fr")![1];
  const best = scores.reduce((a, b) => (b[1] > a[1] ? b : a));
  return best[1] > frenchScore && best[1] >= 2 ? best[0] : "fr";
}

/** Removes what a voice reads badly: markdown, emojis, abbreviated amounts. */
export function toSpokenText(text: string) {
  // A list stays on screen: only its first sentence is read aloud.
  const cleanText = text
    .replace(/\s*•[\s\S]*$/, "")
    .replace(/\s*:$/, ".")
    .replace(/(\d)\ufe0f?\u20e3/g, "$1.")
    .replace(/\p{Extended_Pictographic}|\ufe0f|\u200d/gu, "")
    .replace(/[*_#`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (detectSpokenLanguage(cleanText) !== "fr") return cleanText;

  return cleanText
    .replace(/(\d)\s?k\s?MAD\b/gi, "$1 mille dirhams")
    .replace(/\bMAD\b/g, "dirhams");
}

const SEARCH_PHRASES: Record<SpokenLanguage, string[]> = {
  ar: ["لحظة، أبحث لك."],
  de: ["Einen Moment, ich schaue nach."],
  en: ["One moment, let me check."],
  es: ["Un momento, lo busco."],
  fr: [
    "D'accord, je regarde ça.",
    "Une seconde, je cherche.",
    "Je vérifie tout de suite.",
  ],
  it: ["Un attimo, controllo."],
};
let searchPhraseIndex = 0;

/** Short sentence said while the answer is being prepared. */
export function getSearchPhrase(question: string) {
  const phrases = SEARCH_PHRASES[detectSpokenLanguage(question)];
  return phrases[searchPhraseIndex++ % phrases.length];
}

const isNaturalVoice = (voice: SpeechSynthesisVoice) =>
  /natural|neural/i.test(voice.name);

// Recorded by native speakers of their language: no foreign accent.
const isNativeVoice = (voice: SpeechSynthesisVoice) =>
  isNaturalVoice(voice) || /google/i.test(voice.name);

/**
 * Best native voice of the browser for a language. Edge ships neural
 * "Natural" voices; Chrome has "Google" ones; Windows voices come last.
 */
export function pickBrowserVoice(
  voices: SpeechSynthesisVoice[],
  language: SpokenLanguage,
) {
  const locale = SPOKEN_LOCALES[language];
  const score = (voice: SpeechSynthesisVoice) =>
    (isNaturalVoice(voice) ? 8 : 0) +
    (voice.lang.replace("_", "-") === locale ? 4 : 0) +
    (/denise/i.test(voice.name) ? 2 : 0) +
    (/google/i.test(voice.name) ? 1 : 0);

  return (
    voices
      .filter((voice) => voice.lang.toLowerCase().startsWith(language))
      .sort((a, b) => score(b) - score(a))[0] ?? null
  );
}

/** Browsers load their voices asynchronously: wait briefly the first time. */
async function loadBrowserVoices(): Promise<SpeechSynthesisVoice[]> {
  const synthesis = window.speechSynthesis;
  const voices = synthesis.getVoices();
  if (voices.length) return voices;

  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 1000);
    synthesis.addEventListener(
      "voiceschanged",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
  return synthesis.getVoices();
}

/**
 * Must be called synchronously from a user gesture (click on Parler, Lancer,
 * Audio...). It creates the session-wide audio element and plays a short
 * silent clip so Safari/WebKit unlocks it for the asynchronous ElevenLabs
 * playback that happens after transcription + orchestration + TTS fetches,
 * long after the gesture's transient activation has expired.
 */
/**
 * Turns a getUserMedia/MediaRecorder failure into an actionable French message
 * instead of one generic notice for every cause.
 */
export function describeMicrophoneError(error: unknown) {
  const name = error instanceof Error ? error.name : "";
  switch (name) {
    case "NotFoundError":
    case "OverconstrainedError":
      return "Aucun micro détecté. Branche un micro ou vérifie Windows > Confidentialité > Microphone.";
    case "NotAllowedError":
    case "SecurityError":
      return "Accès au micro refusé. Autorise le micro pour ce site dans le navigateur (icône à gauche de l'adresse).";
    case "NotReadableError":
      return "Le micro est utilisé par une autre application. Ferme-la puis réessaie.";
    default:
      return "Microphone indisponible ou permission refusée.";
  }
}

export function primeVoicePlayback() {
  if (typeof window === "undefined" || typeof Audio === "undefined") return;
  if (window.__naiaVoicePrimed) return;

  const audio = window.__naiaPrimedAudio ?? new Audio();
  window.__naiaPrimedAudio = audio;

  // Never interrupt an ongoing NAIA playback with the silent unlock clip.
  if (!audio.paused) return;

  window.__naiaVoicePrimed = true;
  audio.onended = null;
  audio.onerror = null;
  audio.muted = true;
  audio.src = SILENT_AUDIO_DATA_URL;

  try {
    const playAttempt = audio.play();
    void playAttempt
      ?.then(() => {
        if (audio.src === SILENT_AUDIO_DATA_URL) {
          audio.pause();
        }
      })
      .catch(() => {
        window.__naiaVoicePrimed = false;
      });
  } catch {
    window.__naiaVoicePrimed = false;
  }
}

function getReusableVoiceAudioElement() {
  const audio = window.__naiaPrimedAudio ?? new Audio();
  // Keep the element session-wide so any later user gesture unlocks it.
  window.__naiaPrimedAudio = audio;
  return audio;
}

export function playElevenLabsVoice({
  onBlocked,
  onEnded,
  onStarted,
  text: rawText,
}: {
  onBlocked: (message: string) => void;
  onEnded: () => void;
  onStarted: () => void;
  text: string;
  voiceId?: string;
}) {
  let audio: HTMLAudioElement | null = null;
  let objectUrl = "";
  let isCancelled = false;
  let hasEnded = false;
  let hasStarted = false;
  const text = toSpokenText(rawText);
  const language = detectSpokenLanguage(text);

  const cleanup = () => {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = "";
    }
  };

  const handle: VoicePlaybackHandle = {
    pause: () => {
      if (hasEnded) return;

      hasEnded = true;
      isCancelled = true;
      audio?.pause();
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      cleanup();
      if (window.__naiaCurrentAudio === handle) {
        window.__naiaCurrentAudio = undefined;
      }
      onEnded();
    },
  };

  const finish = () => {
    if (hasEnded) return;

    hasEnded = true;
    cleanup();
    if (window.__naiaCurrentAudio === handle) {
      window.__naiaCurrentAudio = undefined;
    }
    onEnded();
  };

  const start = () => {
    if (hasStarted) return;

    hasStarted = true;
    onStarted();
  };

  const fallbackToBrowserVoice = (message: string) => {
    if (isCancelled || hasEnded) return;

    if (!("speechSynthesis" in window)) {
      onBlocked(message);
      finish();
      return;
    }

    onBlocked(`${message} Lecture via la voix du navigateur.`);
    speakWithBrowser(
      pickBrowserVoice(window.speechSynthesis.getVoices?.() ?? [], language),
      () => {
        onBlocked(
          `${getBrowserName()} a bloque la lecture audio. Clique sur Audio ou Parler pour relancer.`,
        );
        finish();
      },
    );
  };

  const speakWithBrowser = (
    voice: SpeechSynthesisVoice | null,
    onFailed: () => void,
  ) => {
    window.speechSynthesis.cancel();
    let hasFailed = false;
    // One utterance per sentence: natural pauses, and Chrome cuts off its
    // online voices after about 15 seconds in a single utterance.
    const sentences = text.split(/(?<=[.!?])\s+(?=\p{Lu})/u);
    sentences.forEach((sentence, index) => {
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.lang = voice?.lang ?? SPOKEN_LOCALES[language];
      if (voice) utterance.voice = voice;
      utterance.rate = VOICE_PLAYBACK_RATE;
      utterance.pitch = 1;
      utterance.volume = 1;
      utterance.onstart = start;
      if (index === sentences.length - 1) utterance.onend = finish;
      utterance.onerror = () => {
        // Cancelling the fallback (handle.pause) also fires onerror; a real
        // synthesis failure only matters while this playback is still live.
        if (isCancelled || hasEnded || hasFailed) return;

        hasFailed = true;
        window.speechSynthesis.cancel();
        onFailed();
      };
      window.speechSynthesis.speak(utterance);
    });
  };

  const playAudioBlob = async (blob: Blob) => {
    if (isCancelled) return;

    objectUrl = URL.createObjectURL(blob);
    audio = getReusableVoiceAudioElement();
    audio.muted = false;
    audio.preload = "auto";
    audio.src = objectUrl;
    audio.defaultPlaybackRate = VOICE_PLAYBACK_RATE;
    audio.playbackRate = VOICE_PLAYBACK_RATE;
    audio.onended = finish;
    audio.onerror = () => {
      fallbackToBrowserVoice(
        "ElevenLabs a renvoye un audio illisible pour ce navigateur.",
      );
    };

    try {
      await audio.play();
      start();
    } catch {
      fallbackToBrowserVoice(
        `${getBrowserName()} a bloque la lecture ElevenLabs.`,
      );
    }
  };

  window.__naiaCurrentAudio?.pause();
  window.__naiaCurrentAudio = handle;

  const requestElevenLabs = () =>
    fetch("/api/naia/voice", {
      body: JSON.stringify({
        text: text.slice(0, VOICE_TEXT_MAX_LENGTH),
      }),
      cache: "no-store",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      method: "POST",
    })
      .then(async (response) => {
        if (isCancelled) return;

        const contentType = response.headers.get("content-type") ?? "";
        if (response.ok && contentType.startsWith("audio/")) {
          await playAudioBlob(await response.blob());
          return;
        }

        let payload: BrowserVoicePayload = {};
        if (contentType.includes("application/json")) {
          payload = (await response
            .json()
            .catch(() => ({}))) as BrowserVoicePayload;
        }

        fallbackToBrowserVoice(
          getVoiceFallbackMessage(payload, response.status),
        );
      })
      .catch(() => {
        fallbackToBrowserVoice(
          "ElevenLabs est indisponible ou non configure sur cet environnement.",
        );
      });

  // A native browser voice (Edge, Chrome) has no foreign accent, unlike the ElevenLabs voices
  // available on the free plan, so it comes first when the browser has one.
  if (typeof window.speechSynthesis?.getVoices === "function") {
    void loadBrowserVoices().then((voices) => {
      if (isCancelled) return;
      const voice = pickBrowserVoice(voices, language);
      if (voice && isNativeVoice(voice)) {
        speakWithBrowser(voice, () => void requestElevenLabs());
      } else {
        void requestElevenLabs();
      }
    });
  } else {
    void requestElevenLabs();
  }

  return handle;
}

function getVoiceFallbackMessage(payload: BrowserVoicePayload, status: number) {
  if (payload.reason === "missing-elevenlabs-config") {
    return "ElevenLabs n'est pas configure sur cet environnement.";
  }

  if (payload.reason === "elevenlabs-error") {
    return payload.message
      ? `ElevenLabs a refuse la synthese (${payload.message}).`
      : `ElevenLabs a refuse la synthese (${payload.code ?? status}).`;
  }

  if (payload.reason === "elevenlabs-network-error") {
    return "ElevenLabs ne repond pas pour le moment.";
  }

  if (payload.reason === "elevenlabs-non-audio-response") {
    return "ElevenLabs n'a pas renvoye de fichier audio.";
  }

  return "Lecture ElevenLabs indisponible.";
}

function getBrowserName() {
  const userAgent = navigator.userAgent;

  if (userAgent.includes("Edg/")) return "Edge";
  if (userAgent.includes("Chrome/") || userAgent.includes("CriOS/")) {
    return "Chrome";
  }
  if (userAgent.includes("Firefox/")) return "Firefox";
  if (userAgent.includes("Safari/")) return "Safari";

  return "Le navigateur";
}
