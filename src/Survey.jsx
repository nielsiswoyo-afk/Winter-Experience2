import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Burst, Celebrate } from "./Games";
import { submitRating } from "./rating";

/* The closing slide: "Did you enjoy having Christmas dinner with me?" -> rating 1-10 -> thanks.
   The whole area is data-game, so drags and taps here never change the slide, and the
   component never touches the music engine. Every timer is cleared on unmount. */

export const SURVEY_TEXT = {
  yes: "Yes",
  no: "No",
  submit: "Submit",
  replay: "Replay Experience",
  teases: [
    "Nope, try again \u{1F604}",
    "Too slow!",
    "The No button is shy",
    "Maybe press Yes?",
    "It really likes running",
    "Okay, how about Yes?",
  ],
  labels: [
    "Could be merrier",
    "Pretty good",
    "Really lovely",
    "Magical \u2728",
  ],
};

const PAD = 14;
const hit = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const grow = (r, k) => ({
  x: r.x - k,
  y: r.y - k,
  w: r.w + k * 2,
  h: r.h + k * 2,
});
const labelFor = (n) =>
  SURVEY_TEXT.labels[n <= 3 ? 0 : n <= 6 ? 1 : n <= 8 ? 2 : 3];

export default function FinalSurvey({ finale: given, ghost, onReplay }) {
  const finale = given || { question: '', rating: '', thanks: '' }
  const [stage, setStage] = useState("ask"); // ask | yes | rate | thanks
  const [rating, setRating] = useState(0);
  const [runs, setRuns] = useState(0);
  const [pos, setPos] = useState(null); // top-left of the No button inside the arena
  const [burst, setBurst] = useState(null);
  const [confetti, setConfetti] = useState(0);
  const arena = useRef(null);
  const qRef = useRef(null);
  const yesRef = useRef(null);
  const noRef = useRef(null);
  const spacer = useRef(null);
  const scaleRef = useRef(1);
  const moved = useRef(false);
  const timer = useRef(0);
  const radios = useRef([]);

  useEffect(() => () => clearTimeout(timer.current), []);
  const endConfetti = useCallback(() => setConfetti(0), []);

  // the arena-relative rectangle of an element
  const rel = (el) => {
    const a = arena.current.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - a.left, y: r.top - a.top, w: r.width, h: r.height };
  };

  // Before the first escape the No button sits where its hidden twin is in the row.
  useLayoutEffect(() => {
    if (ghost || stage !== "ask" || !arena.current) return undefined;
    const settle = () => {
      if (!spacer.current || !arena.current) return;
      const a = arena.current.getBoundingClientRect();
      if (moved.current) {
        // keep an escaped button inside the arena if the screen changed size
        setPos((p) => {
          if (!p || !noRef.current) return p;
          const w = noRef.current.offsetWidth;
          const h = noRef.current.offsetHeight;
          const x = Math.min(
            Math.max(PAD, p.x),
            Math.max(PAD, a.width - w - PAD),
          );
          const y = Math.min(
            Math.max(PAD, p.y),
            Math.max(PAD, a.height - h - PAD),
          );
          return x === p.x && y === p.y ? p : { x, y };
        });
        return;
      }
      const r = rel(spacer.current);
      setPos((p) =>
        p && Math.abs(p.x - r.x) < 0.5 && Math.abs(p.y - r.y) < 0.5
          ? p
          : { x: r.x, y: r.y },
      );
    };
    settle();
    const ro = new ResizeObserver(settle);
    ro.observe(arena.current);
    return () => ro.disconnect();
  }, [ghost, stage]);

  // The No button never answers: it jumps somewhere safe instead.
  const runAway = () => {
    if (
      stage !== "ask" ||
      !arena.current ||
      !noRef.current ||
      !yesRef.current ||
      !qRef.current
    )
      return;
    const a = arena.current.getBoundingClientRect();
    const no = { w: noRef.current.offsetWidth, h: noRef.current.offsetHeight };
    const nextScale = Math.min(1.9, 1 + 0.12 * (runs + 1));
    const yes = rel(yesRef.current);
    const k = nextScale / scaleRef.current;
    const yesNext = grow(
      {
        x: yes.x + (yes.w - yes.w * k) / 2,
        y: yes.y + (yes.h - yes.h * k) / 2,
        w: yes.w * k,
        h: yes.h * k,
      },
      14,
    );
    const q = grow(rel(qRef.current), 10);
    const maxX = a.width - no.w - PAD;
    const maxY = a.height - no.h - PAD;
    const here = pos || { x: 0, y: 0 };
    let best = null;
    let bestD = -1;
    for (let i = 0; i < 60; i++) {
      const x = PAD + Math.random() * Math.max(0, maxX - PAD);
      const y = PAD + Math.random() * Math.max(0, maxY - PAD);
      const cand = { x, y, w: no.w, h: no.h };
      if (hit(cand, yesNext) || hit(cand, q)) continue;
      const d = Math.hypot(x - here.x, y - here.y);
      if (d >= Math.min(a.width, a.height) * 0.3) {
        best = { x, y };
        break;
      }
      if (d > bestD) {
        bestD = d;
        best = { x, y };
      }
    }
    if (!best) best = { x: PAD, y: Math.max(PAD, maxY) }; // a corner as the last resort
    moved.current = true;
    scaleRef.current = nextScale;
    setPos(best);
    setRuns((n) => n + 1);
  };

  const sayYes = () => {
    if (stage !== "ask" || !arena.current || !yesRef.current) return;
    const y = rel(yesRef.current);
    setBurst({ x: y.x + y.w / 2, y: y.y + y.h / 2 });
    setConfetti((c) => c + 1);
    setStage("yes");
    timer.current = setTimeout(() => setStage("rate"), 800);
  };

  const pick = (n, focus) => {
    const v = Math.min(10, Math.max(1, n));
    setRating(v);
    if (focus && radios.current[v - 1]) radios.current[v - 1].focus();
  };
  const onScaleKey = (e) => {
    const k = e.key;
    let n = null;
    if (k === "ArrowRight" || k === "ArrowUp") n = (rating || 0) + 1;
    else if (k === "ArrowLeft" || k === "ArrowDown") n = (rating || 2) - 1;
    else if (k === "Home") n = 1;
    else if (k === "End") n = 10;
    else if (/^[1-9]$/.test(k)) n = Number(k);
    else if (k === "0") n = 10;
    if (n == null) return;
    e.preventDefault();
    pick(n, true);
  };

  const submit = () => {
    if (!rating) return;
    submitRating({
      rating,
      answer: "yes",
      escapes: runs,
      at: new Date().toISOString(),
    });
    setConfetti((c) => c + 1);
    setStage("thanks");
  };

  if (ghost) {
    return (
      <div className="sv">
        <div className="sv-panel">
          <h2 className="sv-q">{finale.question}</h2>
        </div>
      </div>
    );
  }

  const tease = runs
    ? SURVEY_TEXT.teases[(runs - 1) % SURVEY_TEXT.teases.length]
    : "\u00a0";
  const thanks = finale.thanks.replace("{rating}", String(rating));

  return (
    <>
      <div className="sv" ref={arena} data-ui="true" data-game="true">
        {stage === "ask" || stage === "yes" ? (
          <div className="sv-panel" key="ask">
            <span className="sv-spark" aria-hidden="true">
              {"\u2726"}
            </span>
            <h2 className="sv-q" ref={qRef}>
              {finale.question}
            </h2>
            <div className="sv-row">
              <button
                type="button"
                className="sv-yes"
                ref={yesRef}
                style={{ "--s": scaleRef.current }}
                onClick={sayYes}
                disabled={stage === "yes"}
              >
                {SURVEY_TEXT.yes}
              </button>
              <button
                type="button"
                className="sv-no sv-twin"
                ref={spacer}
                tabIndex={-1}
                aria-hidden="true"
              >
                {SURVEY_TEXT.no}
              </button>
            </div>
            <p className="sv-tease" aria-live="polite">
              {tease}
            </p>
          </div>
        ) : null}

        {stage === "ask" ? (
          <button
            type="button"
            className="sv-no"
            ref={noRef}
            style={
              pos
                ? {
                    transform:
                      "translate3d(" +
                      pos.x.toFixed(1) +
                      "px," +
                      pos.y.toFixed(1) +
                      "px,0)",
                    visibility: "visible",
                  }
                : undefined
            }
            aria-label="No (this button runs away)"
            onPointerDown={(e) => {
              if (e.pointerType === "mouse" && e.button !== 0) return;
              e.preventDefault();
              runAway();
            }}
            onClick={(e) => {
              if (e.detail === 0) runAway(); // keyboard activation
            }}
          >
            {SURVEY_TEXT.no}
          </button>
        ) : null}

        {burst && stage === "yes" ? (
          <div
            className="so-burst sv-burst"
            style={{ left: burst.x, top: burst.y, "--T": "0s" }}
          >
            <Burst />
          </div>
        ) : null}

        {stage === "rate" ? (
          <div className="sv-panel" key="rate">
            <h2 className="sv-q">{finale.rating}</h2>
            <div className="sv-big" aria-live="polite">
              <b key={rating} className={rating ? "pop" : ""}>
                {rating || "\u2013"}
              </b>
              <span>/10</span>
            </div>
            <div
              className="sv-scale"
              role="radiogroup"
              aria-label="Rating from 1 to 10"
              onKeyDown={onScaleKey}
            >
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={n + " out of 10"}
                  tabIndex={rating === n || (!rating && n === 1) ? 0 : -1}
                  ref={(el) => (radios.current[n - 1] = el)}
                  className={
                    "sv-n" +
                    (n <= rating ? " on" : "") +
                    (n === rating ? " sel" : "")
                  }
                  onClick={() => pick(n, false)}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="sv-tease">{rating ? labelFor(rating) : "\u00a0"}</p>
            <button
              type="button"
              className="sv-submit"
              disabled={!rating}
              onClick={submit}
            >
              {SURVEY_TEXT.submit}
            </button>
          </div>
        ) : null}

        {stage === "thanks" ? (
          <div className="sv-panel" key="thanks">
            <div className="sv-big done">
              <b>{rating}</b>
              <span>/10</span>
            </div>
            <h2 className="sv-q">{thanks}</h2>
            {onReplay ? (
              <button type="button" className="sv-replay" onClick={onReplay}>
                {SURVEY_TEXT.replay}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {confetti ? (
        <Celebrate
          key={confetti}
          soft={stage === "thanks"}
          ms={stage === "thanks" ? 6500 : 3200}
          onEnd={endConfetti}
        />
      ) : null}
    </>
  );
}
