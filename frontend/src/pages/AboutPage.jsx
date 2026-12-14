import React from 'react';
import { IcoWarn } from '../components/icons.jsx';
import { SectionEyebrow } from '../components/shared.jsx';

import photoKenneth from '../../photo/KennethOwenGozali.png';
import photoKristanto from '../../photo/KristantoWinata.png';
import photoWesley from '../../photo/WesleyPeyfendo.png';

export default function AboutPage() {
  return (
    <div className="page-enter">
      {/* Header */}
      <section className="container" style={{ paddingTop: 56, paddingBottom: 32 }}>
        <div style={{ maxWidth: 760 }}>
          <h1 className="display" style={{ fontSize: 44, fontWeight: 600, margin: '0 0 18px' }}>
            How WriteLens works
          </h1>
          <p className="muted" style={{ fontSize: 17, lineHeight: 1.65 }}>
            WriteLens is a final project for the Deep Learning course at BINUS University. It
            compares three models that detect AI-generated English essays, an RNN, an LSTM and a
            fine-tuned BERT.
          </p>
        </div>
      </section>

      {/* Motivation + What it is */}
      <section className="container" style={{ paddingBottom: 48 }}>
        <div className="about-cols">
          <div>
            <h3 className="display" style={{ fontSize: 22, fontWeight: 600, margin: '0 0 12px' }}>
              Why we built this
            </h3>
            <p className="muted" style={{ fontSize: 15, lineHeight: 1.7, margin: 0 }}>
              AI detectors give one number, and people tend to read it as a verdict. In our tests
              the models most often scored human essays as AI, and the cleaner the essay was, the
              more often it happened. WriteLens shows the score together with the warnings that
              apply to that text.
            </p>
          </div>
          <div>
            <h3 className="display" style={{ fontSize: 22, fontWeight: 600, margin: '0 0 12px' }}>
              What it does
            </h3>
            <p className="muted" style={{ fontSize: 15, lineHeight: 1.7, margin: 0 }}>
              WriteLens gives the probability that a text was written by AI, from three models
              trained on essays. The score is a signal and it can be wrong, so it cannot be used
              as proof against anyone.
            </p>
          </div>
        </div>
      </section>

      {/* Methodology */}
      <section className="container" style={{ paddingBottom: 48 }}>
        <SectionEyebrow title="How analysis works" />
        {/* Steps follow the notebooks 00 to 06 in the project root. */}
        <ol style={{ listStyle: 'none', padding: 0, margin: '36px 0 0' }}>
          {[
            {
              t: 'Data Collecting',
              body: 'We used two public datasets. DAIGT v2 holds English essays written by school students, together with AI essays generated on the same prompts by models such as ChatGPT, Llama 2, Mistral and Claude. MAGE holds human and AI texts of other kinds, such as news, reviews, stories and scientific writing.',
            },
            {
              t: 'Data Preprocessing',
              body: 'Empty, duplicate and very short texts were removed. The essays were split by prompt, so every model is tested on essay topics it never saw in training. We also measured how many spelling mistakes each essay has, because AI essays almost never have any and a model could learn that clean writing means AI.',
            },
            {
              t: 'Modelling',
              body: 'A plain RNN and an LSTM were trained from scratch, and BERT (bert-base-uncased) was fine-tuned from its pretrained weights. The training data was chosen first, by training the RNN on several data options and comparing them on validation data only. All three models give one score that runs from human to AI.',
            },
            {
              t: 'Analysis',
              body: 'The models were compared on the test essays and on MAGE. Most mistakes are human essays flagged as AI, and essays with very few spelling mistakes are flagged far more often. A very high score is no guarantee either, many of the human essays BERT got wrong had a score close to 100%. On writing that is not a student essay the models are close to guessing.',
            },
            {
              t: 'Deployment',
              body: 'The trained models run behind this website. You paste an essay, pick a model, and see its score next to the scores of the other two. Style features such as word complexity and sentence length are shown beside the score to describe the text, the models do not use them.',
            },
          ].map((c, i) => (
            <li
              key={c.t}
              style={{
                display: 'grid',
                gridTemplateColumns: '56px minmax(0, 220px) minmax(0, 1fr)',
                gap: 24,
                padding: '26px 0',
                borderTop: '1px solid var(--border)',
                borderBottom: i === 4 ? '1px solid var(--border)' : undefined,
              }}
              className="method-row"
            >
              <span className="mono" style={{ fontSize: 14, color: 'var(--accent)', paddingTop: 3 }}>
                {String(i + 1).padStart(2, '0')}
              </span>
              <h4 className="display" style={{ fontSize: 19, fontWeight: 600, margin: 0 }}>
                {c.t}
              </h4>
              <p className="muted" style={{ fontSize: 15, lineHeight: 1.7, margin: 0, maxWidth: 680 }}>
                {c.body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* Disclaimer */}
      <section className="container" style={{ paddingBottom: 48 }}>
        <div
          className="card"
          style={{
            padding: 32,
            background:
              'linear-gradient(160deg, rgba(244,124,124,0.04), transparent 70%), var(--surface)',
          }}
        >
          <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start' }}>
            <div
              style={{
                flexShrink: 0,
                width: 44,
                height: 44,
                borderRadius: 10,
                background: 'rgba(244,124,124,.1)',
                border: '1px solid rgba(244,124,124,.3)',
                color: 'var(--ai)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <IcoWarn size={20} />
            </div>
            <div>
              <h3
                className="display"
                style={{ fontSize: 22, fontWeight: 600, margin: '0 0 14px' }}
              >
                Limitations
              </h3>
              <ul
                style={{
                  margin: 0,
                  padding: 0,
                  listStyle: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  fontSize: 14.5,
                  lineHeight: 1.65,
                  color: 'var(--text-2)',
                }}
              >
                <li>No tool can tell for certain whether a text was written by a human or by AI.</li>
                <li>
                  <strong style={{ color: 'var(--text)' }}>Do not use the score to accuse anyone.</strong>{' '}
                  Clean human essays with few spelling mistakes are often scored as AI.
                </li>
                <li>
                  Texts under 150 words are shorter than any human essay in the training data, so
                  their scores are less reliable.
                </li>
                <li>
                  The models were trained on English student essays. On other kinds of writing
                  their scores were close to guessing.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="container" style={{ paddingBottom: 48 }}>
        <SectionEyebrow title="Who built this" />
        <div className="grid-3" style={{ marginTop: 32 }}>
          {[
            { n: 'Kenneth Owen Gozali', r: 'Models & training', img: photoKenneth },
            { n: 'Kristanto Winata', r: 'Frontend & UX', img: photoKristanto },
            { n: 'Wesley Peyfendo', r: 'Research & data', img: photoWesley },
          ].map((p, i) => (
            <div
              key={i}
              className="card card-pad"
              style={{ display: 'flex', gap: 14, alignItems: 'center' }}
            >
              <img
                className="avatar"
                src={p.img}
                alt={p.n}
                style={{ objectFit: 'cover', padding: 0 }}
              />
              <div>
                <div style={{ fontWeight: 500, fontSize: 14 }}>{p.n}</div>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                  {p.r}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
