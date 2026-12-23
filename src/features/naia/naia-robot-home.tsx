"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { CrmLeadSummary } from "@/features/crm/contracts";

import { naiaAgents, type NaiaAgentId } from "./agents";
import { NaiaSearchPreview } from "./naia-search-preview";
import { resolveSearchPreview } from "./quick-answers";
import type { NaiaRobot, NaiaRobotMood } from "./naia-robot-scene";

const TYPING_MS = 38;
const HOLD_MS = 2600;
const DELETE_MS = 14;
const NEXT_PROMPT_MS = 250;
const ANSWER_MS = 22;

const suggestions = [
  "Quelles sont mes priorités commerciales aujourd'hui ?",
  "Quels sont les leads à relancer dans le CRM ?",
  "Résume mon pipeline commercial.",
  "Présente-toi, NAIA.",
];

const moodLabels: Record<NaiaRobotMood, string> = {
  idle: "En attente",
  listening: "Je vous écoute",
  speaking: "Je vous réponds",
  thinking: "Je réfléchis",
};

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function RobotStage({
  close,
  mood,
  waveKey,
}: {
  close: boolean;
  mood: NaiaRobotMood;
  waveKey: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [robot, setRobot] = useState<NaiaRobot | null>(null);
  const [isUnavailable, setIsUnavailable] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let created: NaiaRobot | null = null;

    // three.js is only downloaded when this screen is opened.
    void import("./naia-robot-scene")
      .then(({ createNaiaRobot }) => {
        if (!isMounted || !canvasRef.current) return;
        created = createNaiaRobot(canvasRef.current, {
          reducedMotion: prefersReducedMotion(),
        });
        setRobot(created);
      })
      .catch(() => {
        if (isMounted) setIsUnavailable(true);
      });

    return () => {
      isMounted = false;
      created?.dispose();
    };
  }, []);

  useEffect(() => robot?.setMood(mood), [mood, robot]);
  useEffect(() => robot?.setClose(close), [close, robot]);
  useEffect(() => robot?.wave(), [robot, waveKey]);

  return (
    <div className="nr-stage" data-mood={mood}>
      {isUnavailable ? (
        <div aria-hidden="true" className="nr-fallback">
          <span />
          <span />
        </div>
      ) : (
        <canvas
          aria-label={`Robot NAIA : ${moodLabels[mood]}`}
          onClick={() => robot?.celebrate()}
          ref={canvasRef}
          role="img"
        />
      )}
      <div className="nr-status">
        <i /> {moodLabels[mood]}
      </div>
    </div>
  );
}

/** Example prompts typed and erased in a loop inside the empty input. */
function TypingPrompt() {
  const [text, setText] = useState("");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let promptIndex = 0;
    let length = 0;
    let isDeleting = false;

    const step = () => {
      const prompt = suggestions[promptIndex];
      if (prefersReducedMotion()) {
        setText(prompt);
        return;
      }
      length = isDeleting ? Math.max(0, length - 2) : length + 1;
      setText(prompt.slice(0, length));

      let delay = isDeleting ? DELETE_MS : TYPING_MS;
      if (!isDeleting && length >= prompt.length) {
        isDeleting = true;
        delay = HOLD_MS;
      } else if (isDeleting && length === 0) {
        isDeleting = false;
        promptIndex = (promptIndex + 1) % suggestions.length;
        delay = NEXT_PROMPT_MS;
      }
      timer = setTimeout(step, delay);
    };
    timer = setTimeout(step, NEXT_PROMPT_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div aria-hidden="true" className="nr-typing">
      {text}
      <b />
    </div>
  );
}

function renderBold(text: string) {
  return text
    .split("**")
    .map((part, index) =>
      index % 2 ? <strong key={index}>{part}</strong> : part,
    );
}

function TypedAnswer({
  onTypingChange,
  text,
}: {
  onTypingChange: (isTyping: boolean) => void;
  text: string;
}) {
  const [length, setLength] = useState(0);
  const endRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const step = prefersReducedMotion()
      ? text.length
      : Math.max(2, Math.ceil(text.length / 120));
    let current = 0;
    onTypingChange(true);
    const timer = setInterval(() => {
      current = Math.min(text.length, current + step);
      setLength(current);
      endRef.current?.scrollIntoView?.({ block: "nearest" });
      if (current >= text.length) {
        clearInterval(timer);
        onTypingChange(false);
      }
    }, ANSWER_MS);
    return () => {
      clearInterval(timer);
      onTypingChange(false);
    };
  }, [onTypingChange, text]);

  return (
    <>
      {/* Screen readers get the whole answer once, not letter by letter. */}
      <p className="sr-only" role="status">
        {text.replaceAll("**", "")}
      </p>
      <p aria-hidden="true" className="nr-answer">
        {renderBold(text.slice(0, length))}
        <span ref={endRef} />
      </p>
    </>
  );
}

const searchSteps = [
  "Je cherche dans tes données",
  "J'analyse ce que j'ai trouvé",
  "Je prépare ma réponse",
];

/** Shows that NAIA is working, step by step, until the answer arrives. */
function SearchProgress({ steps }: { steps: string[] }) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setStepIndex((index) => Math.min(index + 1, steps.length - 1)),
      1100,
    );
    return () => clearInterval(timer);
  }, [steps]);

  return (
    <div className="nr-search">
      <small>NAIA</small>
      <p role="status">
        {steps[stepIndex]}
        <span aria-hidden="true" className="nr-dots">
          <i />
          <i />
          <i />
        </span>
      </p>
      <div aria-hidden="true" className="nr-search-bar" />
    </div>
  );
}

export function NaiaRobotHome({
  activeAgentId,
  actions,
  answer,
  command,
  isListening,
  isRunning: isSearching,
  isSpeaking,
  isTranscribing,
  isVoiceOn,
  micLevel,
  notice,
  onAgentClick,
  onChangeCommand,
  onEnterCockpit,
  onOpenDashboard,
  onOpenPage,
  onRunCommand,
  onStartVoice,
  onStopSpeaking,
  onStopVoice,
  onToggleVoice,
  previewLeads,
  question,
  questionId,
  userName,
}: {
  activeAgentId: NaiaAgentId | null;
  actions: React.ReactNode;
  answer: string;
  command: string;
  isListening: boolean;
  isRunning: boolean;
  isSpeaking: boolean;
  isTranscribing: boolean;
  isVoiceOn: boolean;
  micLevel: number;
  notice: string;
  onAgentClick: (id: NaiaAgentId) => void;
  onChangeCommand: (value: string) => void;
  onEnterCockpit: () => void;
  onOpenDashboard: () => void;
  onOpenPage: (route: string) => void;
  onRunCommand: (command: string) => void;
  onStartVoice: () => void;
  onStopSpeaking: () => void;
  onStopVoice: () => void;
  onToggleVoice: () => void;
  previewLeads: CrmLeadSummary[];
  question: string;
  questionId: number;
  userName: string;
}) {
  const [isTyping, setIsTyping] = useState(false);
  const isRunning = isSearching || isTranscribing;
  const mood: NaiaRobotMood = isListening
    ? "listening"
    : isRunning
      ? "thinking"
      : isSpeaking || isTyping
        ? "speaking"
        : "idle";
  const preview = useMemo(
    () => resolveSearchPreview(question, previewLeads),
    [question, previewLeads],
  );
  const hasConversation = Boolean(question || answer || isRunning);

  const submit = () => {
    if (command.trim() && !isRunning) onRunCommand(command);
  };

  return (
    <div className="nr-shell">
      <style>{styles}</style>
      <i className="nr-guide" style={{ left: "var(--col)" }} />
      <i className="nr-guide" style={{ left: "50%" }} />
      <i className="nr-guide" style={{ right: "var(--col)" }} />

      <RobotStage
        close={hasConversation || mood !== "idle"}
        mood={mood}
        waveKey={userName}
      />

      <header className="nr-nav">
        <div className="nr-logo">
          <svg aria-hidden="true" height="27" viewBox="0 0 27 27" width="27">
            <defs>
              <linearGradient id="nr-logo-gradient" x1="0" x2="1" y1="0" y2="1">
                <stop stopColor="#e6cb86" />
                <stop offset=".5" stopColor="#c9a84c" />
                <stop offset="1" stopColor="#5b9bd5" />
              </linearGradient>
            </defs>
            <path
              d="M24 9V8a6 6 0 0 0-6-6H9a7 7 0 0 0-7 7v9a7 7 0 0 0 7 7h9a6 6 0 0 0 6-6v-1"
              fill="none"
              stroke="url(#nr-logo-gradient)"
              strokeLinecap="round"
              strokeWidth="3"
            />
            <circle cx="10.5" cy="13.5" fill="#ffffff" r="1.9" />
            <circle cx="16.5" cy="13.5" fill="#ffffff" r="1.9" />
          </svg>
          NAIA
        </div>
        <button className="nr-link" onClick={onOpenDashboard} type="button">
          ← Dashboard
        </button>
        <button
          aria-pressed={isVoiceOn}
          className="nr-link"
          onClick={onToggleVoice}
          type="button"
        >
          Voix : {isVoiceOn ? "activée" : "coupée"}
        </button>
        <button className="nr-button" onClick={onEnterCockpit} type="button">
          Entrer dans le cockpit
        </button>
      </header>

      <nav aria-label="Agents NAIA" className="nr-agents">
        {naiaAgents
          .filter((agent) => agent.id !== "naia")
          .map((agent) => (
            <button
              aria-label={`Ouvrir ${agent.name}, ${agent.role}`}
              className={agent.id === activeAgentId ? "is-active" : undefined}
              key={agent.id}
              onClick={() => onAgentClick(agent.id)}
              type="button"
            >
              <span>{agent.name}</span>
              <small>{agent.role}</small>
            </button>
          ))}
      </nav>

      <section aria-label="Poser une question" className="nr-ask">
        <div aria-hidden="true" className="nr-quote-tab">
          “
        </div>
        <form
          className="nr-box"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          {command ? null : <TypingPrompt />}
          <textarea
            aria-label="Votre question à NAIA"
            onChange={(event) => onChangeCommand(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
            }}
            rows={3}
            value={command}
          />
          <div className="nr-box-actions">
            <button
              className={isListening ? "is-listening" : undefined}
              disabled={isRunning}
              onClick={isListening ? onStopVoice : onStartVoice}
              type="button"
            >
              {isListening ? "■ Terminer" : "● Parler"}
            </button>
            {isSpeaking ? (
              <button onClick={onStopSpeaking} type="button">
                ■ Silence
              </button>
            ) : null}
            <button
              className="nr-send"
              disabled={isRunning || !command.trim()}
              type="submit"
            >
              Demander ↗
            </button>
          </div>
        </form>
        {isListening ? (
          <div aria-hidden="true" className="nr-meter">
            <span>Micro</span>
            <i>
              <b style={{ transform: `scaleX(${micLevel})` }} />
            </i>
          </div>
        ) : null}
        {notice ? (
          <p className="nr-notice" role="status">
            {notice}
          </p>
        ) : null}
      </section>

      <section aria-label="Conversation" className="nr-panel">
        {hasConversation ? (
          <>
            {question ? (
              <div className="nr-question">
                <small>{userName || "Vous"}</small>
                <p>{question}</p>
              </div>
            ) : null}
            {preview && !isListening && !isTranscribing ? (
              <NaiaSearchPreview
                key={questionId}
                leads={previewLeads}
                onOpen={() => onOpenPage(preview.route)}
                preview={preview}
              />
            ) : null}
            {isRunning ? (
              <SearchProgress
                key={isTranscribing && !isSearching ? "voice" : "search"}
                steps={
                  isTranscribing && !isSearching
                    ? ["Je transcris ce que tu as dit"]
                    : searchSteps
                }
              />
            ) : answer && !isListening ? (
              <div className="nr-reply">
                <small>NAIA</small>
                <TypedAnswer
                  key={answer}
                  onTypingChange={setIsTyping}
                  text={answer}
                />
                {actions}
              </div>
            ) : null}
          </>
        ) : (
          <div className="nr-suggestions">
            <small>Essayez de me demander</small>
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                onClick={() => onRunCommand(suggestion)}
                type="button"
              >
                <i /> {suggestion}
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="nr-headline">
        <small>L&apos;assistante intelligente de Qarizmi</small>
        <h1>
          <span className="nr-line-one">Bonjour,</span>
          <span className="nr-line-two">je suis NAIA</span>
        </h1>
      </div>
    </div>
  );
}

const styles = `
.nr-shell{--col:5%;--ink:#14293c;--dim:#5c6b7a;--line:rgba(20,41,60,.12);--paper:#f6f3ec;--gold:#b08d4f;--gold-light:#d4b978;--blue:#2f74b5;
  --brand:linear-gradient(90deg,#d4b978,#b08d4f,#2f74b5);
  --mono:var(--font-geist-mono),ui-monospace,Menlo,monospace;
  position:relative;height:100dvh;min-height:620px;overflow:hidden;background:var(--paper);color:var(--ink);
  font-family:var(--font-geist-sans),"Helvetica Neue",Arial,sans-serif}
.nr-shell button{cursor:pointer;font:inherit;color:inherit}
.nr-shell button:disabled{cursor:not-allowed;opacity:.4}
.nr-shell button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.nr-shell small{display:block;font:500 11px/1.45 var(--mono);letter-spacing:.05em;text-transform:uppercase;color:var(--dim)}
.nr-guide{position:absolute;top:0;bottom:0;width:1px;background:var(--line);pointer-events:none}
.nr-stage{position:absolute;inset:0}
.nr-stage canvas{display:block;width:100%;height:100%;cursor:pointer}
.nr-status{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;
  padding:7px 14px;border:1px solid rgba(20,41,60,.16);border-radius:99px;background:rgba(246,243,236,.94);
  font:500 11px/1 var(--mono);letter-spacing:.05em;text-transform:uppercase;white-space:nowrap;pointer-events:none}
.nr-status i{width:7px;height:7px;border-radius:50%;background:#8a9aad}
.nr-stage:not([data-mood=idle]) .nr-status i{background:var(--gold);animation:nrPulse 1s ease-in-out infinite}
.nr-fallback{position:absolute;left:50%;top:50%;width:210px;height:200px;transform:translate(-50%,-50%);display:flex;
  align-items:center;justify-content:center;gap:40px;border:20px solid transparent;border-radius:46px;
  background:linear-gradient(#04101c,#04101c) padding-box,var(--brand) border-box}
.nr-fallback span{width:26px;height:34px;border-radius:50%;background:#fff;box-shadow:0 0 16px #fff;animation:nrBlink 4s infinite}
.nr-nav{position:absolute;inset:0 0 auto;height:52px;display:flex;align-items:center;gap:22px;padding:0 var(--col);
  background:#14293c;color:#fff;border-bottom:2px solid var(--gold)}
.nr-logo{display:flex;align-items:center;gap:10px;margin-right:auto;font-size:18px;font-weight:500}
.nr-link{padding:8px 0;border:0;background:none;font:500 11px/1 var(--mono)!important;letter-spacing:.05em;text-transform:uppercase}
.nr-link:hover{color:var(--gold-light)}
.nr-button{height:32px;padding:0 16px;border:1.5px solid transparent;
  background:var(--gold-light);color:#14293c!important;
  font:500 11px/1 var(--mono)!important;letter-spacing:.05em;text-transform:uppercase}
.nr-button:hover{background:#fff}
.nr-agents{position:absolute;top:52px;left:var(--col);right:var(--col);height:56px;display:flex;overflow-x:auto;
  background:rgba(246,243,236,.7);border-bottom:1px solid var(--line);scrollbar-width:none}
.nr-agents button{position:relative;flex:1 0 auto;min-width:84px;padding:0 10px;border:0;border-right:1px solid var(--line);
  background:none;text-align:left;transition:background .2s}
.nr-agents span{display:block;font-size:13px;font-weight:500}
.nr-agents small{font-size:9px;white-space:nowrap}
.nr-agents button:hover{background:#fff}
.nr-agents button.is-active{background:#fff;box-shadow:inset 0 -3px var(--gold)}
.nr-ask{position:absolute;top:19%;left:var(--col);width:27%}
.nr-quote-tab{width:42px;height:42px;display:grid;place-items:center;border:1px solid rgba(20,41,60,.3);border-bottom:0;
  background:var(--paper);font:700 34px/1 Georgia,serif;padding-top:14px}
.nr-box{position:relative;border:1px solid rgba(20,41,60,.3);background:rgba(246,243,236,.92);transition:border-color .2s}
.nr-box:focus-within{border-color:var(--gold)}
.nr-box textarea{position:relative;display:block;width:100%;min-height:92px;padding:14px;border:0;outline:0;resize:none;
  background:transparent!important;color:var(--ink)!important;font:400 14px/1.5 var(--font-geist-sans),Arial,sans-serif}
.nr-typing{position:absolute;inset:14px 14px auto;color:var(--dim);font:400 12px/1.5 var(--mono);text-transform:uppercase}
.nr-typing b{display:inline-block;width:6px;height:11px;margin-left:3px;background:var(--ink);animation:nrCaret 1s steps(1) infinite}
.nr-box:focus-within .nr-typing{opacity:.45}
.nr-box-actions{display:flex;border-top:1px solid var(--line)}
.nr-box-actions button{min-height:42px;padding:0 14px;border:0;border-right:1px solid var(--line);background:none;
  font:500 11px/1 var(--mono);letter-spacing:.04em;text-transform:uppercase}
.nr-box-actions button:hover:not(:disabled){background:#fff}
.nr-box-actions .is-listening{color:#8a6a2f;animation:nrPulse 1s ease-in-out infinite}
.nr-box-actions .nr-send{margin-left:auto;border-right:0;background:var(--ink);color:var(--paper)}
.nr-box-actions .nr-send:hover:not(:disabled){background:var(--blue)}
.nr-notice{margin:10px 0 0;padding:8px 10px;border-left:2px solid var(--gold);background:rgba(255,255,255,.75);font-size:12px;line-height:1.45}
.nr-panel{position:absolute;top:19%;right:var(--col);bottom:110px;width:27%;overflow-y:auto;scrollbar-width:thin}
.nr-suggestions button{display:flex;align-items:center;gap:12px;width:100%;min-height:46px;padding:8px 4px;border:0;
  border-bottom:1px solid rgba(20,41,60,.16);background:none;text-align:left;font-size:13.5px;line-height:1.35}
.nr-suggestions small{padding-bottom:10px;border-bottom:1px solid rgba(20,41,60,.3)}
.nr-suggestions i{flex:0 0 5px;height:5px;border-radius:50%;background:var(--ink);transition:transform .2s}
.nr-suggestions button:hover i{transform:scale(1.8);background:var(--gold)}
.nr-question{padding-bottom:14px;border-bottom:1px solid rgba(20,41,60,.2);animation:nrIn .5s ease both}
.nr-question p{margin:6px 0 0;font-size:14px;line-height:1.45;color:rgba(20,41,60,.78)}
.nr-reply{padding-top:14px;animation:nrIn .5s ease both}
.nr-answer{margin:8px 0 16px;white-space:pre-line;font-size:16px;line-height:1.5}
.nr-search{padding-top:14px;animation:nrIn .3s ease both}
.nr-search p{display:flex;align-items:center;gap:12px;margin:8px 0 14px;font-size:16px;line-height:1.5}
.nr-search-bar{height:3px;background:linear-gradient(90deg,transparent,var(--gold),var(--blue),transparent) 0 0/50% 100% no-repeat rgba(20,41,60,.1);animation:nrSearch 1.2s linear infinite}
.nr-meter{display:flex;align-items:center;gap:12px;margin-top:10px;font:500 11px/1 var(--mono);text-transform:uppercase;color:var(--dim)}
.nr-meter i{flex:1;height:8px;overflow:hidden;background:rgba(20,41,60,.12)}
.nr-meter b{display:block;height:100%;background:linear-gradient(90deg,var(--gold-light),var(--blue));transform-origin:left;transition:transform .08s linear}
.nr-dots{display:flex;gap:6px}
.nr-dots i{width:8px;height:8px;border-radius:50%;background:var(--gold);animation:nrPulse 1s ease-in-out infinite}
.nr-dots i:nth-child(2){animation-delay:.15s}.nr-dots i:nth-child(3){animation-delay:.3s}
.nr-headline{position:absolute;left:var(--col);bottom:34px;pointer-events:none}
.nr-headline h1{display:flex;flex-direction:column;align-items:flex-start;margin:12px 0 0;font-size:clamp(30px,3.7vw,68px);
  font-weight:400;line-height:1;letter-spacing:-.03em}
.nr-headline span{padding:.1em .22em .16em;border:2px solid transparent}
.nr-line-one{background:linear-gradient(var(--paper),var(--paper)) padding-box,linear-gradient(90deg,#b08d4f,#2f74b5) border-box}
.nr-line-two{margin-top:-2px;background:linear-gradient(var(--paper),var(--paper)) padding-box,linear-gradient(90deg,#d4b978,#b08d4f,#2f74b5) border-box}
@keyframes nrSearch{from{background-position:-100% 0}to{background-position:200% 0}}
@keyframes nrPulse{50%{opacity:.35}}
@keyframes nrCaret{50%{opacity:0}}
@keyframes nrIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes nrBlink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
@media (max-height:760px) and (min-width:901px){.nr-headline small{display:none}.nr-headline h1{font-size:34px}}
@media (max-width:900px){
  .nr-shell{height:auto;min-height:100dvh;overflow:visible;padding:0 16px 96px}
  .nr-guide,.nr-headline{display:none}
  .nr-nav{position:sticky;top:0;z-index:5;margin:0 -16px;padding:0 16px;gap:12px}
  .nr-nav .nr-link{display:none}
  .nr-stage{position:relative;height:46dvh;margin:0 -16px}
  .nr-shell{display:flex;flex-direction:column}
  .nr-nav{order:-2}.nr-stage{order:-1}.nr-agents{order:3}
  .nr-status{bottom:10px}
  .nr-ask,.nr-panel,.nr-agents{position:static;width:auto}
  .nr-panel{padding:20px 0;overflow:visible}
  .nr-agents{flex-shrink:0}
}
@media (prefers-reduced-motion:reduce){.nr-shell *{animation:none!important;transition:none!important}}
`;
