import React, { useEffect, useRef, useState } from 'react';
import VIZ from '../data/detection_viz.json';
import { SAMPLES } from '../samples.js';

// Scores come from detection_viz.json, made by export_viz_data.py from the real
// test-set predictions. The x axis is the model's log-odds, so the extremes do not
// all collapse onto 0% and 100%.

const W = 640;
const H = 360;
const LEFT = 24;
const RIGHT = 616;
const TOP = 70;
const BASE = 300;
const GRID = VIZ.grid;
const NAV_H = 64; // height of the sticky nav bar in styles.css
const SCROLL_PER_STEP = 0.75; // viewport heights of scrolling per step

const MODELS = [
  ['rnn', 'RNN'],
  ['lstm', 'LSTM'],
  ['bert', 'BERT'],
];

const STEPS = [
  {
    ds: 'essays',
    title: 'The essays',
    body: [
      'Every dot is one essay from the test set, written on topics the models never saw in training. Green dots were written by students, red dots by language models.',
      'Mixed together like this there is no visible pattern. The model has to find one in the text itself.',
    ],
  },
  {
    ds: 'essays',
    title: 'Each model scores the essays',
    body: [
      'The model reads every essay and places it somewhere between human and AI. Essays with similar scores pile up, one pile for each group.',
      'Switch between the models. The more the two piles overlap, the more essays that model gets wrong.',
    ],
  },
  {
    ds: 'essays',
    title: 'Draw the line',
    body: [
      'Everything right of the line is called AI. Drag it and watch the mistakes change.',
      'Moving it right flags fewer human essays but lets more AI essays through. The numbers count every essay in the test set.',
    ],
  },
  {
    ds: 'other',
    title: 'Outside student essays',
    body: [
      'These texts are news, stories, reviews, forum posts, Wikipedia passages and scientific writing. Half were written by people, half by language models.',
      'Here the two piles sit on top of each other, so no line separates them well. Outside student essays the score tells you very little.',
    ],
  },
];

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fixed per-dot randomness so dots keep their place between renders.
const JITTER = (() => {
  const r = seeded(11);
  const make = () => Array.from({ length: 200 }, () => ({ sx: r(), sy: r(), u: 0.1 + r() * 0.8 }));
  return { human: make(), ai: make() };
})();

const COLORS = { human: 'var(--human)', ai: 'var(--ai)' };
const sigmoid = z => 1 / (1 + Math.exp(-z));
const logit = p => Math.log(p / (1 - p));
const fmtPct = p => (p < 0.01 ? '<1%' : p > 0.99 ? '>99%' : `${Math.round(p * 100)}%`);
const fmtInt = n => n.toLocaleString('en-US');
const snippet = (text, n = 9) => `${text.split(/\s+/).slice(0, n).join(' ')}...`;

function Legend() {
  return (
    <div style={{ display: 'flex', gap: 18, fontSize: 13, color: 'var(--text-2)' }}>
      {[['human', 'Human-written'], ['ai', 'AI-generated']].map(([k, label]) => (
        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: COLORS[k] }} />
          {label}
        </span>
      ))}
    </div>
  );
}

function Metric({ value, label }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div className="mono display" style={{ fontSize: 24, fontWeight: 600 }}>{value}</div>
      <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{label}</div>
    </div>
  );
}

export default function DetectionExplainer() {
  const [step, setStep] = useState(0);
  const [model, setModel] = useState('bert');
  const [prob, setProb] = useState(0.5);
  const [dragging, setDragging] = useState(false);
  // progress runs from 0 to STEPS.length while the card is pinned; it drives the step.
  const [progress, setProgress] = useState(0);
  // layout: whether the card fits the screen and can be pinned, and where it sits.
  const [layout, setLayout] = useState({ pinned: false, cardH: 0, top: NAV_H + 16, track: 0 });
  const trackRef = useRef(null);
  const cardRef = useRef(null);
  const svgRef = useRef(null);

  // Pin the card while the page scrolls past a tall track, and turn the scroll
  // position inside that track into the current step. No timers.
  // Tallest card height seen since the last window resize. Step texts differ a little in
  // length; using the maximum keeps the pinned card from shifting or unpinning mid-way.
  const maxCardH = useRef(0);
  useEffect(() => {
    const measure = e => {
      const vh = window.innerHeight;
      if (e && e.type === 'resize') maxCardH.current = 0;
      maxCardH.current = Math.max(maxCardH.current, cardRef.current ? cardRef.current.offsetHeight : 0);
      const cardH = maxCardH.current;
      const room = vh - NAV_H;
      const pinned = cardH > 0 && cardH + 24 <= room;
      const next = {
        pinned,
        cardH,
        top: Math.round(NAV_H + Math.max(12, (room - cardH) / 2)),
        track: pinned ? Math.round(STEPS.length * SCROLL_PER_STEP * vh) : 0,
      };
      setLayout(prev =>
        prev.pinned === next.pinned &&
        prev.cardH === next.cardH &&
        prev.top === next.top &&
        prev.track === next.track
          ? prev
          : next,
      );
    };
    measure();
    const ro = 'ResizeObserver' in window ? new ResizeObserver(measure) : null;
    if (ro && cardRef.current) ro.observe(cardRef.current);
    window.addEventListener('resize', measure);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    if (!layout.pinned) return undefined;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = trackRef.current.getBoundingClientRect();
        const p = ((layout.top - rect.top) / layout.track) * STEPS.length;
        const clamped = Math.max(0, Math.min(STEPS.length, p));
        setProgress(clamped);
        setStep(Math.min(STEPS.length - 1, Math.floor(clamped)));
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, [layout]);

  const s = STEPS[step];
  const d = VIZ.models[model][s.ds];
  const [lo, hi] = d.range;
  const span = hi - lo;
  const xOf = z => LEFT + ((z - lo) / span) * (RIGHT - LEFT);
  const idxOf = z => Math.max(0, Math.min(GRID - 1, Math.round(((z - lo) / span) * (GRID - 1))));
  const zAt = i => lo + (i / (GRID - 1)) * span;
  const yOf = v => BASE - v * (BASE - TOP);

  const showDist = step > 0;
  const showLine = step >= 2;

  const thrIdx = idxOf(Math.max(lo, Math.min(hi, logit(prob))));
  const thrZ = zAt(thrIdx);
  const thrX = xOf(thrZ);
  const flagged = d.human_flagged[thrIdx];
  const missed = d.ai_missed[thrIdx];
  const accuracy = 1 - (flagged + missed) / (d.n_human + d.n_ai);

  const curvePath = vals => {
    let p = `M ${LEFT} ${BASE}`;
    vals.forEach((v, i) => {
      p += ` L ${(LEFT + (i / (GRID - 1)) * (RIGHT - LEFT)).toFixed(1)} ${yOf(v).toFixed(1)}`;
    });
    return `${p} L ${RIGHT} ${BASE} Z`;
  };

  const callout = {
    human: { x: LEFT + 0.28 * (RIGHT - LEFT), y: TOP + 0.35 * (BASE - TOP) },
    ai: { x: LEFT + 0.66 * (RIGHT - LEFT), y: TOP + 0.62 * (BASE - TOP) },
  };

  const dots = ['human', 'ai'].flatMap(cls =>
    d.dots[cls].map((z, i) => {
      const j = JITTER[cls][i];
      let x;
      let y;
      if (!showDist) {
        if (i === 0) {
          ({ x, y } = callout[cls]);
        } else {
          x = LEFT + 14 + j.sx * (RIGHT - LEFT - 28);
          y = TOP - 30 + j.sy * (BASE - TOP + 20);
        }
      } else {
        const v = Math.max(d.curves[cls][idxOf(z)], 0.05);
        x = xOf(z);
        y = BASE - 6 - j.u * v * (BASE - TOP - 12);
      }
      return { key: `${cls}-${i}`, cls, x, y, i };
    }),
  );

  // When pinned, buttons scroll the page to the step so scroll and step stay in sync.
  const goTo = i => {
    if (!layout.pinned) {
      setStep(i);
      setProgress(i + 1);
      return;
    }
    const rect = trackRef.current.getBoundingClientRect();
    const y = window.scrollY + rect.top - layout.top + ((i + 0.05) / STEPS.length) * layout.track;
    window.scrollTo({ top: Math.ceil(y), behavior: 'smooth' });
  };

  const pointerToProb = e => {
    const rect = svgRef.current.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const z = lo + ((sx - LEFT) / (RIGHT - LEFT)) * span;
    return sigmoid(Math.max(lo, Math.min(hi, z)));
  };
  const onPointerDown = e => {
    if (!showLine) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    setProb(pointerToProb(e));
  };
  const onPointerMove = e => {
    if (dragging) setProb(pointerToProb(e));
  };
  const nudge = delta => {
    setProb(sigmoid(zAt(Math.max(0, Math.min(GRID - 1, thrIdx + delta)))));
  };

  const pct = (v, total) => `${(v / total) * 100}%`;

  return (
    // Sticky only moves inside its parent's content box, so the track gets a real height.
    <div ref={trackRef} style={{ height: layout.pinned ? layout.cardH + layout.track : 'auto' }}>
    <div
      ref={cardRef}
      className="card"
      style={{
        padding: '28px 32px 32px',
        position: layout.pinned ? 'sticky' : 'relative',
        top: layout.pinned ? layout.top : undefined,
      }}
    >
      {/* Progress, filled by how far the page has been scrolled */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
        {STEPS.map((st, i) => (
          <button
            key={st.title}
            type="button"
            aria-label={`Step ${i + 1}: ${st.title}`}
            onClick={() => goTo(i)}
            style={{ flex: 1, padding: '8px 0', background: 'none', border: 0, cursor: 'pointer' }}
          >
            <div style={{ height: 3, borderRadius: 2, background: 'var(--border-2)', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  background: 'var(--accent)',
                  width: `${Math.max(0, Math.min(1, progress - i)) * 100}%`,
                }}
              />
            </div>
          </button>
        ))}
      </div>

      <div className="explainer">
        {/* Chart */}
        <div>
          <div
            style={{
              position: 'relative',
              backgroundImage: 'radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px)',
              backgroundSize: '26px 26px',
              borderRadius: 10,
            }}
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              style={{
                width: '100%',
                display: 'block',
                userSelect: 'none',
                touchAction: showLine ? 'none' : 'auto',
                cursor: showLine ? 'ew-resize' : 'default',
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={() => setDragging(false)}
              onPointerCancel={() => setDragging(false)}
            >
              <g style={{ opacity: showDist ? 1 : 0, transition: 'opacity .6s' }}>
                {['human', 'ai'].map(cls => (
                  <path
                    key={cls}
                    d={curvePath(d.curves[cls])}
                    fill={COLORS[cls]}
                    fillOpacity={0.07}
                    stroke={COLORS[cls]}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                  />
                ))}
                <line x1={LEFT} x2={RIGHT} y1={BASE} y2={BASE} stroke="var(--border-2)" />
                <text x={LEFT} y={BASE + 28} fill="var(--human)" fontSize="15" fontWeight="600">
                  More human
                </text>
                <text x={RIGHT} y={BASE + 28} fill="var(--ai)" fontSize="15" fontWeight="600" textAnchor="end">
                  More AI
                </text>
              </g>

              {dots.map(p => (
                <circle
                  key={p.key}
                  r={5.5}
                  fill={COLORS[p.cls]}
                  fillOpacity={0.85}
                  style={{
                    transform: `translate(${p.x}px, ${p.y}px)`,
                    transition: `transform 900ms cubic-bezier(.2,.7,.2,1) ${p.i * 6}ms`,
                  }}
                />
              ))}

              {showLine && (
                <line x1={thrX} x2={thrX} y1={TOP - 26} y2={BASE} stroke="var(--text)" strokeWidth={2} />
              )}
            </svg>

            {/* Text overlays, positioned in the same coordinates as the svg */}
            {!showDist &&
              ['human', 'ai'].map(cls => (
                <div
                  key={cls}
                  className="card"
                  style={{
                    position: 'absolute',
                    left: pct(callout[cls].x + 12, W),
                    top: pct(callout[cls].y + 10, H),
                    width: 190,
                    padding: '10px 12px',
                    background: 'var(--surface-2)',
                    fontSize: 12,
                    lineHeight: 1.5,
                    pointerEvents: 'none',
                  }}
                >
                  <div style={{ color: COLORS[cls], fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    {cls === 'human' ? 'Human-written' : 'AI-generated'}
                  </div>
                  <div className="muted">{snippet(SAMPLES[cls][0])}</div>
                </div>
              ))}

            {showLine && (
              <div
                style={{
                  position: 'absolute',
                  left: pct(thrX, W),
                  top: pct(TOP - 44, H),
                  transform: 'translate(-50%, -50%)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  pointerEvents: 'none',
                  whiteSpace: 'nowrap',
                }}
              >
                <span style={{ color: 'var(--human)', fontWeight: 600, fontSize: 14 }}>Human ←</span>
                <span className="tabs" style={{ pointerEvents: 'auto', padding: 3 }}>
                  <button type="button" className="tab" aria-label="Move line left" onClick={() => nudge(-4)} style={{ border: 0, background: 'none', padding: '4px 10px' }}>
                    ‹
                  </button>
                  <button type="button" className="tab" aria-label="Move line right" onClick={() => nudge(4)} style={{ border: 0, background: 'none', padding: '4px 10px' }}>
                    ›
                  </button>
                </span>
                <span style={{ color: 'var(--ai)', fontWeight: 600, fontSize: 14 }}>→ AI</span>
              </div>
            )}
          </div>

          {/* Always laid out so the card keeps one height on every step. */}
          <div
            aria-hidden={!showLine}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 12,
              marginTop: 18,
              visibility: showLine ? 'visible' : 'hidden',
            }}
          >
            <Metric value={`${(accuracy * 100).toFixed(1)}%`} label="Accuracy" />
            <Metric value={fmtInt(flagged)} label={`of ${fmtInt(d.n_human)} humans flagged as AI`} />
            <Metric value={fmtInt(missed)} label={`of ${fmtInt(d.n_ai)} AI texts missed`} />
          </div>
        </div>

        {/* Text */}
        <div>
          <div style={{ color: 'var(--accent)', fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
            Step {step + 1} of {STEPS.length}
          </div>
          <h3 className="display" style={{ fontSize: 28, fontWeight: 600, margin: '0 0 16px' }}>
            {s.title}
          </h3>
          {s.body.map(par => (
            <p key={par} className="muted" style={{ fontSize: 15, lineHeight: 1.7, margin: '0 0 14px' }}>
              {par}
            </p>
          ))}
          <div style={{ margin: '18px 0' }}>
            <Legend />
          </div>
          <div
            className="tabs tabs-model"
            aria-hidden={!showDist}
            style={{ marginBottom: 12, visibility: showDist ? 'visible' : 'hidden' }}
          >
            {MODELS.map(([k, label]) => (
              <div key={k} className={`tab ${model === k ? 'active' : ''}`} onClick={() => setModel(k)}>
                {label}
              </div>
            ))}
          </div>
          <div className="muted" style={{ fontSize: 13, visibility: showLine ? 'visible' : 'hidden' }}>
            Line at {fmtPct(sigmoid(thrZ))} AI probability
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => goTo(Math.max(0, step - 1))}
              disabled={step === 0}
              style={{ opacity: step === 0 ? 0.4 : 1, padding: '9px 16px' }}
            >
              Back
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => goTo(Math.min(STEPS.length - 1, step + 1))}
              disabled={step === STEPS.length - 1}
              style={{ opacity: step === STEPS.length - 1 ? 0.4 : 1, padding: '9px 16px' }}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}
