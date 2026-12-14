"""Export model scores for the "How the models decide" slideshow on the WriteLens homepage.

Reads results/test_preds_{model}.csv (DAIGT test split) and results/mage_preds_{model}.csv
(MAGE, other kinds of writing) and writes one small JSON file the frontend imports.
Run it again after retraining so the website shows the new scores:

    python export_viz_data.py results frontend/src/data/detection_viz.json
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

MODELS = ["rnn", "lstm", "bert"]
DATASETS = {"essays": "test_preds_{}.csv", "other": "mage_preds_{}.csv"}
EPS = 1e-6
GRID = 401
DOTS_PER_CLASS = 60
SEED = 7


def logit(p):
    p = np.clip(p, EPS, 1 - EPS)
    return np.log(p / (1 - p))


def density(values, xs, bandwidth):
    # Histogram on the grid, then a gaussian blur. Normalised so the peak is 1.
    step = xs[1] - xs[0]
    edges = np.concatenate([xs - step / 2, [xs[-1] + step / 2]])
    hist, _ = np.histogram(values, bins=edges)
    half = int(4 * bandwidth / step) + 1
    k = np.exp(-0.5 * (np.arange(-half, half + 1) * step / bandwidth) ** 2)
    smooth = np.convolve(hist, k, mode="same")
    return smooth / smooth.max()


def export_one(path, rng):
    df = pd.read_csv(path, usecols=["label", "prob"])
    z = logit(df["prob"].to_numpy(dtype=float))
    y = df["label"].to_numpy(dtype=int)

    lo, hi = np.percentile(z, [0.5, 99.5])
    pad = (hi - lo) * 0.06
    lo, hi = min(lo - pad, -1.0), max(hi + pad, 1.0)
    xs = np.linspace(lo, hi, GRID)
    bandwidth = (hi - lo) / 45

    human, ai = np.sort(z[y == 0]), np.sort(z[y == 1])
    out = {
        "range": [round(float(lo), 4), round(float(hi), 4)],
        "n_human": int(len(human)),
        "n_ai": int(len(ai)),
        # threshold xs[i]: humans with score >= xs[i] are flagged, AI with score < xs[i] are missed
        "human_flagged": (len(human) - np.searchsorted(human, xs, side="left")).tolist(),
        "ai_missed": np.searchsorted(ai, xs, side="left").tolist(),
        "curves": {},
        "dots": {},
    }
    for name, vals in [("human", human), ("ai", ai)]:
        clipped = np.clip(vals, lo, hi)
        out["curves"][name] = [round(float(v), 3) for v in density(clipped, xs, bandwidth)]
        pick = rng.choice(len(clipped), size=min(DOTS_PER_CLASS, len(clipped)), replace=False)
        out["dots"][name] = [round(float(v), 3) for v in clipped[pick]]
    return out


def main():
    res_dir = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    rng = np.random.default_rng(SEED)
    data = {"grid": GRID, "models": {}}
    for m in MODELS:
        data["models"][m] = {ds: export_one(res_dir / pat.format(m), rng) for ds, pat in DATASETS.items()}
        for ds, d in data["models"][m].items():
            mid = int(np.argmin(np.abs(np.linspace(*d["range"], GRID))))
            acc = 1 - (d["human_flagged"][mid] + d["ai_missed"][mid]) / (d["n_human"] + d["n_ai"])
            print(f"{m:5s} {ds:7s} range={d['range']} n_h={d['n_human']} n_ai={d['n_ai']} "
                  f"flagged@0.5={d['human_flagged'][mid]} missed@0.5={d['ai_missed'][mid]} acc={acc:.3f}")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print("written", out_path, f"{out_path.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
