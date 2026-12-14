import React, { useState, useMemo, useRef } from 'react';
import mammoth from 'mammoth';
import { IcoText, IcoUpload, IcoLens, IcoWarn, IcoCheck, IcoInfo } from '../components/icons.jsx';
import { Stat } from '../components/shared.jsx';
import ScoreRing from '../components/ScoreRing.jsx';
import FeatureRow from '../components/FeatureRow.jsx';
import RadarChart from '../components/RadarChart.jsx';
import { analyzeText as analyzeTextAPI, saveFeedback } from '../services/api.js';
import { generateInsightsLocal } from '../utils/analyzeLocal.js';
import { SAMPLES } from '../samples.js';

const MODEL_OPTIONS = [
  { key: 'bert', label: 'BERT', note: 'pretrained transformer' },
  { key: 'lstm', label: 'LSTM', note: 'trained from scratch' },
  { key: 'rnn', label: 'RNN', note: 'trained from scratch' },
];


function LoadingResults() {
  return (
    <div className="card card-pad" style={{ padding: 48, textAlign: 'center' }}>
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: 14,
          background: 'var(--accent)',
          margin: '0 auto 22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#06201E',
          animation: 'spin 2s linear infinite',
        }}
      >
        <IcoLens size={24} />
      </div>
      <h3 className="display" style={{ fontSize: 22, fontWeight: 600, margin: '0 0 10px' }}>
        Scoring the text
      </h3>
      <p className="muted" style={{ fontSize: 14, margin: 0 }}>
        The RNN, LSTM and BERT are reading the text.
      </p>
    </div>
  );
}

function ModelScores({ scores, active }) {
  const order = ['bert', 'lstm', 'rnn', 'gb'].filter(k => scores && k in scores);
  return (
    <div className="card card-pad" style={{ padding: 32 }}>
      <h3 className="display" style={{ fontSize: 22, fontWeight: 600, margin: '0 0 6px' }}>
        Model comparison
      </h3>
      <p className="muted" style={{ fontSize: 14, margin: '0 0 22px', maxWidth: 560 }}>
        The same text scored by every model. BERT was the most accurate on unseen essay topics
        (test F1 0.937), followed by the LSTM (0.891) and the RNN (0.864).
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {order.map(k => {
          const v = scores[k];
          const color = v < 35 ? 'var(--human)' : v < 65 ? 'var(--ambig)' : 'var(--ai)';
          return (
            <div key={k} style={{ display: 'grid', gridTemplateColumns: '70px 1fr 52px', gap: 14, alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 13, color: k === active ? 'var(--text)' : 'var(--text-2)', fontWeight: k === active ? 600 : 400 }}>
                {k.toUpperCase()}
              </span>
              <div style={{ height: 10, borderRadius: 5, background: 'var(--border-2)', overflow: 'hidden' }}>
                <div style={{ width: `${v}%`, height: '100%', background: color, opacity: k === active ? 1 : 0.6, transition: 'width .4s' }} />
              </div>
              <span className="mono" style={{ fontSize: 13, textAlign: 'right' }}>{v}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FeedbackBox({ text, model }) {
  const [truth, setTruth] = useState('');
  const [tester, setTester] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const onSave = async () => {
    if (!truth) {
      setMsg('Choose who really wrote the text first.');
      return;
    }
    setBusy(true);
    try {
      const res = await saveFeedback(text, truth, model, tester);
      setMsg(`Saved. ${res.total} test results so far.`);
    } catch (err) {
      setMsg(`Not saved, ${err.message}.`);
    }
    setBusy(false);
  };

  return (
    <div className="card card-pad" style={{ padding: 32 }}>
      <h3 className="display" style={{ fontSize: 22, fontWeight: 600, margin: '0 0 6px' }}>
        User testing
      </h3>
      <p className="muted" style={{ fontSize: 14, margin: '0 0 18px', maxWidth: 560 }}>
        If you know who really wrote this text, save it as a test result. The scores of all three
        models are stored with it so the results can be analysed later.
      </p>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="tabs">
          {[['human', 'Human wrote it'], ['ai', 'AI wrote it']].map(([k, label]) => (
            <div key={k} className={`tab ${truth === k ? 'active' : ''}`} onClick={() => setTruth(k)}>
              {label}
            </div>
          ))}
        </div>
        <input
          className="ta"
          style={{ minHeight: 0, height: 40, width: 220, padding: '8px 12px', resize: 'none' }}
          placeholder="Tester name (optional)"
          value={tester}
          onChange={e => setTester(e.target.value)}
        />
        <button className="btn btn-primary" onClick={onSave} disabled={busy} style={{ opacity: busy ? 0.55 : 1 }}>
          Save result
        </button>
      </div>
      {msg && (
        <p className="mono" style={{ fontSize: 12, color: 'var(--text-2)', margin: '14px 0 0' }}>
          {msg}
        </p>
      )}
    </div>
  );
}

function Results({ result, text }) {
  const { aiProb, features, wordCount, sentenceCount, insights } = result;
  const zone = result.zone || (aiProb < 35 ? 'human' : aiProb < 65 ? 'ambiguous' : 'ai');
  const zoneText =
    result.zoneLabel ||
    (zone === 'human'
      ? 'Likely human'
      : zone === 'ambiguous'
      ? 'Ambiguous zone'
      : 'AI-like patterns');
  const zoneDesc =
    result.zoneDesc ||
    (zone === 'human'
      ? 'Most features sit inside typical human ranges.'
      : zone === 'ambiguous'
      ? 'The model is not sure about this text.'
      : 'Several features overlap with patterns AI models tend to produce.');
  const tagClass =
    zone === 'human' ? 'tag-human' : zone === 'ai' ? 'tag-ai' : 'tag-ambig';

  // Use backend insights if available, otherwise generate locally
  const styleInsights =
    insights && insights.length > 0 ? insights : generateInsightsLocal(result);
  const displayInsights = [
    ...(result.warnings || []).map(w => ({ kind: 'warn', text: w })),
    ...styleInsights,
  ];
  const modelName = (result.model || '').toUpperCase();

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Score card */}
      <div
        className="card"
        style={{
          padding: 36,
          display: 'grid',
          gridTemplateColumns: '260px 1fr',
          gap: 40,
          alignItems: 'center',
        }}
      >
        <ScoreRing value={aiProb} />
        <div>
          <span className={`score-tag ${tagClass}`}>{zoneText}</span>
          <h2
            className="display"
            style={{ fontSize: 32, fontWeight: 600, margin: '16px 0 10px', lineHeight: 1.15 }}
          >
            {aiProb}% detected as AI
          </h2>
          <p
            className="muted"
            style={{ fontSize: 15, lineHeight: 1.65, margin: '0 0 20px', maxWidth: 520 }}
          >
            {zoneDesc}
          </p>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            <Stat label="Model" value={modelName} />
            <Stat label="Words" value={wordCount} />
            <Stat label="Sentences" value={sentenceCount} />
            {result.typoRate !== undefined && (
              <Stat label="Misspelled" value={`${(result.typoRate * 100).toFixed(1)}%`} />
            )}
          </div>
          <div className="insight" style={{ marginTop: 22, background: 'rgba(255,255,255,.02)' }}>
            <div
              className="insight-ico"
              style={{ background: 'rgba(240,192,90,.08)', color: 'var(--amber)' }}
            >
              <IcoInfo size={16} />
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.6 }}>
              <strong style={{ color: 'var(--text)', fontWeight: 500 }}>
                For self-assessment only.
              </strong>{' '}
              This score is not definitive proof of authorship and should not be used to accuse or
              grade students.
            </div>
          </div>
        </div>
      </div>

      {/* Insights */}
      {displayInsights.length > 0 && (
        <div>
          <h3 className="display" style={{ fontSize: 20, fontWeight: 600, margin: '0 0 14px' }}>
            Notes
          </h3>
          <div className="grid-3">
            {displayInsights.map((ins, i) => {
              const cfg =
                ins.kind === 'warn'
                  ? {
                      ico: <IcoWarn size={16} />,
                      c: 'var(--ai)',
                      bg: 'rgba(244,124,124,.08)',
                    }
                  : ins.kind === 'good'
                  ? {
                      ico: <IcoCheck size={16} />,
                      c: 'var(--human)',
                      bg: 'rgba(94,224,160,.08)',
                    }
                  : {
                      ico: <IcoInfo size={16} />,
                      c: 'var(--accent)',
                      bg: 'rgba(78,205,196,.08)',
                    };
              return (
                <div key={i} className="insight">
                  <div className="insight-ico" style={{ background: cfg.bg, color: cfg.c }}>
                    {cfg.ico}
                  </div>
                  <div style={{ fontSize: 13.5, color: 'var(--text)', lineHeight: 1.6 }}>
                    {ins.text}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {result.modelScores && <ModelScores scores={result.modelScores} active={result.model} />}

      {/* Feature breakdown */}
      <div className="card card-pad" style={{ padding: 32 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            marginBottom: 8,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
        <div>
            <h3 className="display" style={{ fontSize: 22, fontWeight: 600, margin: '0 0 6px' }}>
              Writing style features
            </h3>
            <p className="muted" style={{ fontSize: 14, margin: 0, maxWidth: 560 }}>
              Each feature shows where your writing falls on the human ↔ AI spectrum. The deep
              learning models read the raw text and do not use these features, they are shown to
              help explain the style of the text.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', paddingTop: 6 }}>
            <span style={{ color: 'var(--human)', fontSize: 12 }}>Human</span>
            <span style={{ color: 'var(--text-3)', fontSize: 12 }}>to</span>
            <span style={{ color: 'var(--ai)', fontSize: 12 }}>AI</span>
          </div>
        </div>
        <div style={{ marginTop: 8 }}>
          {features.map(f => (
            <FeatureRow key={f.key} f={f} />
          ))}
        </div>
      </div>

      {/* Radar chart */}
      <div className="card card-pad" style={{ padding: 32 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            marginBottom: 4,
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h3 className="display" style={{ fontSize: 22, fontWeight: 600, margin: '0 0 6px' }}>
              Style profile
            </h3>
            <p className="muted" style={{ fontSize: 14, margin: 0, maxWidth: 460 }}>
              Your text plotted against the average human and AI profiles across all measured
              features.
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 6 }}>
            <span className="legend-row">
              <span
                className="legend-sw"
                style={{ background: 'var(--accent)', height: 8, width: 18, borderRadius: 4 }}
              />
              Your text
            </span>
            <span className="legend-row">
              <span
                className="legend-sw"
                style={{ background: 'var(--human)', opacity: 0.8, height: 2 }}
              />
              Avg human (dashed)
            </span>
            <span className="legend-row">
              <span
                className="legend-sw"
                style={{ background: 'var(--ai)', opacity: 0.8, height: 2 }}
              />
              Avg AI (dashed)
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0 8px' }}>
          <RadarChart features={features} size={400} />
        </div>
      </div>

      {result.model !== 'gb' && <FeedbackBox text={text} model={result.model} />}
    </div>
  );
}

export function Analyzer() {
  const [tab, setTab] = useState('paste');
  const [model, setModel] = useState('bert');
  const [text, setText] = useState('');
  // One shuffled queue per sample kind, so every essay shows once before any repeats.
  const sampleQueue = useRef({ ai: [], human: [] });
  const [fileName, setFileName] = useState('');
  const [drag, setDrag] = useState(false);
  const [state, setState] = useState('idle');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const wordCount = useMemo(() => (text.match(/[A-Za-z']+/g) || []).length, [text]);
  const canAnalyze = wordCount >= 20;

  const onAnalyze = async () => {
    if (!canAnalyze) return;
    setState('loading');
    setResult(null);
    setError(null);

    try {
      const data = await analyzeTextAPI(text, model);
      setResult(data);
      setState('done');
    } catch (err) {
      setError(`Analysis failed, ${err.message}. Make sure the backend server is running.`);
      setState('idle');
    }
  };

  const onSample = (kind) => {
    let queue = sampleQueue.current[kind];
    if (queue.length === 0) {
      queue = SAMPLES[kind].map((_, i) => i);
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
      // Do not start a new round with the essay that is already in the box.
      if (SAMPLES[kind][queue[queue.length - 1]] === text) queue.unshift(queue.pop());
      sampleQueue.current[kind] = queue;
    }
    setText(SAMPLES[kind][queue.pop()]);
    setFileName('');
    setResult(null);
    setState('idle');
    setError(null);
    setTab('paste');
  };

  const onFile = async (file) => {
    if (!file) return;
    if (file.name.endsWith('.docx')) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        setText(result.value);
        setFileName(file.name);
      } catch {
        setError('Failed to read .docx file.');
      }
    } else {
      const reader = new FileReader();
      reader.onload = (e) => {
        setText(String(e.target.result || ''));
        setFileName(file.name);
      };
      reader.readAsText(file);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, textAlign: 'left' }}>
        <div className="card card-pad" style={{ padding: 28 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 18,
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div className="tabs">
              <div
                className={`tab ${tab === 'paste' ? 'active' : ''}`}
                onClick={() => setTab('paste')}
              >
                <IcoText size={14} /> Paste Text
              </div>
              <div
                className={`tab ${tab === 'upload' ? 'active' : ''}`}
                onClick={() => setTab('upload')}
              >
                <IcoUpload size={14} /> Upload File
              </div>
            </div>
            <div className="tabs">
              {[['ai', 'Sample AI Text'], ['human', 'Sample Human Text']].map(([k, label]) => (
                <div
                  key={k}
                  className={`tab ${SAMPLES[k].includes(text) ? 'active' : ''}`}
                  onClick={() => onSample(k)}
                >
                  {label}
                </div>
              ))}
            </div>
          </div>

          {tab === 'paste' ? (
            <div>
              <textarea
                className="ta"
                placeholder="Paste your essay or writing here..."
                value={text}
                onChange={e => setText(e.target.value)}
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 12,
                  fontSize: 12,
                  color: 'var(--text-3)',
                }}
              >
                <span className="mono">
                  <span style={{ color: wordCount >= 20 ? 'var(--text-2)' : 'var(--ambig)' }}>
                    {wordCount}
                  </span>{' '}
                  words, {text.length} chars
                  {!canAnalyze && wordCount > 0 && (
                    <span style={{ marginLeft: 10, color: 'var(--ambig)' }}>
                      (minimum 20 words)
                    </span>
                  )}
                </span>              </div>
            </div>
          ) : (
            <div
              className={`dz ${drag ? 'drag' : ''}`}
              onDragOver={e => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => {
                e.preventDefault();
                setDrag(false);
                onFile(e.dataTransfer.files[0]);
              }}
              onClick={() => document.getElementById('fileinput').click()}
            >
              <input
                id="fileinput"
                type="file"
                accept=".txt,.docx,.md"
                hidden
                onChange={e => onFile(e.target.files[0])}
              />
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: 'var(--surface)',
                  margin: '0 auto 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent)',
                }}
              >
                <IcoUpload size={22} />
              </div>
              {fileName ? (
                <div>
                  <div style={{ color: 'var(--text)', fontWeight: 500, marginBottom: 4 }}>
                    {fileName}
                  </div>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-3)' }}>
                    {wordCount} words detected, click to replace
                  </div>
                </div>
              ) : (
                <div>
                  <div
                    style={{ color: 'var(--text)', fontWeight: 500, marginBottom: 6, fontSize: 15 }}
                  >
                    Drop your file here, or click to browse
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-3)' }}>
                    Supports .txt, .docx and .md
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="error-banner" style={{ marginTop: 14 }}>
              <IcoInfo size={16} />
              <span>{error}</span>
            </div>
          )}

          <div
            style={{
              marginTop: 22,
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 12,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <div className="tabs tabs-model" style={{ marginRight: 'auto' }} title="Model used for the main score">
              {MODEL_OPTIONS.map(m => (
                <div
                  key={m.key}
                  className={`tab ${model === m.key ? 'active' : ''}`}
                  onClick={() => setModel(m.key)}
                  title={m.note}
                >
                  {m.label}
                </div>
              ))}
            </div>
            {text && (
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setText('');
                  setFileName('');
                  setResult(null);
                  setState('idle');
                  setError(null);
                }}
                style={{ padding: '11px 14px' }}
              >
                Clear
              </button>
            )}
            <button
              className="btn btn-primary"
              onClick={onAnalyze}
              disabled={!canAnalyze || state === 'loading'}
              style={{
                opacity: !canAnalyze || state === 'loading' ? 0.55 : 1,
                cursor: !canAnalyze || state === 'loading' ? 'not-allowed' : 'pointer',
              }}
            >
              {state === 'loading' ? (
                <>
                  <span className="spinner" /> Analyzing...
                </>
              ) : (
                <>
                  <IcoLens size={16} /> Analyze Writing
                </>
              )}
            </button>
          </div>
        </div>

      {state === 'loading' && <LoadingResults />}

      {state === 'done' && result && <Results result={result} text={text} />}
    </div>
  );
}

export default function AnalyzerPage() {
  return (
    <div className="page-enter">
      <section className="container" style={{ paddingTop: 56, paddingBottom: 24 }}>
        <div style={{ maxWidth: 760 }}>
          <h1 className="display" style={{ fontSize: 44, fontWeight: 600, margin: '0 0 14px' }}>
            Analyze your writing
          </h1>
          <p className="muted" style={{ fontSize: 16, lineHeight: 1.6, margin: 0 }}>
            Paste an essay or upload a document. A deep learning model scores how close it is
            to the human and AI essays it was trained on, and the writing style features show
            where your text falls relative to typical human and AI ranges.
          </p>
        </div>
      </section>

      <section className="container" style={{ paddingBottom: 96 }}>
        <Analyzer />
      </section>
    </div>
  );
}
