import React from 'react';
import { IcoClip, IcoLens, IcoChart } from '../components/icons.jsx';
import { SectionEyebrow } from '../components/shared.jsx';
import DetectionExplainer from '../components/DetectionExplainer.jsx';
import { Analyzer } from './AnalyzerPage.jsx';

export default function HomePage({ setPage }) {
  return (
    <div className="page-enter">
      {/* Hero */}
      <section style={{ position: 'relative', overflow: 'hidden', paddingTop: 88, paddingBottom: 40 }}>
        <div
          className="hero-glow"
          style={{ position: 'absolute', top: -240, left: '50%', transform: 'translateX(-50%)' }}
        />
        <div
          className="container"
          style={{ position: 'relative', textAlign: 'center', maxWidth: 880 }}
        >
          <h1
            className="display"
            style={{ fontSize: 'clamp(40px, 6vw, 68px)', fontWeight: 600, margin: '0 0 22px' }}
          >
            Detect AI-written essays
            <br />
            with RNN, LSTM and BERT
          </h1>
          <p
            className="muted"
            style={{ fontSize: 18, lineHeight: 1.6, maxWidth: 640, margin: '0 auto' }}
          >
            Paste an English essay and see how three deep learning models, an RNN, an LSTM and
            BERT, score it. This is only a model experiment, so do not rely on the result.
          </p>
        </div>
      </section>

      <section id="analyzer" className="container" style={{ paddingBottom: 96 }}>
        <Analyzer />
      </section>

      {/* How it works */}
      <section className="container" style={{ paddingTop: 24, paddingBottom: 96 }}>
        <SectionEyebrow
          title="How to use it"
        />
        <div className="grid-3" style={{ marginTop: 48 }}>
          {[
            {
              i: <IcoClip size={20} />,
              n: '01',
              t: 'Paste or Upload',
              d: 'Paste your essay text, or upload a .txt, .md or .docx file.',
            },
            {
              i: <IcoLens size={20} />,
              n: '02',
              t: 'Analyze',
              d: 'The model you pick scores the text. Writing style features such as word complexity and sentence length variance are computed next to it.',
            },
            {
              i: <IcoChart size={20} />,
              n: '03',
              t: 'Read the result',
              d: 'See the AI score, the scores of all three models, and which style features look human-like or AI-like.',
            },
          ].map((s, i) => (
            <div key={i} className="card card-pad" style={{ position: 'relative' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 22,
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: 'var(--accent)',
                    color: '#06201E',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {s.i}
                </div>
                <span className="mono" style={{ color: 'var(--text-3)', fontSize: 12 }}>
                  {s.n}
                </span>
              </div>
              <h3 className="display" style={{ fontSize: 20, fontWeight: 600, margin: '0 0 8px' }}>
                {s.t}
              </h3>
              <p className="muted" style={{ fontSize: 14, lineHeight: 1.65, margin: 0 }}>
                {s.d}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* How the models decide */}
      <section className="container" style={{ paddingBottom: 96 }}>
        <SectionEyebrow
          title="How the models decide"
          sub="Real scores from the RNN, the LSTM and BERT on essays they never saw in training."
        />
        <div style={{ marginTop: 40 }}>
          <DetectionExplainer />
        </div>
      </section>

    </div>
  );
}
