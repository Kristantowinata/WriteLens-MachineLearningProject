import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
ML_DIR = BASE_DIR / "ml"
FRONTEND_BUILD_DIR = BASE_DIR.parent / "frontend" / "dist"

MODEL_PATH = ML_DIR / "model.pkl"
SCALER_PATH = ML_DIR / "scaler.pkl"
FEATURE_RANGES_PATH = ML_DIR / "feature_ranges.json"

DL_CKPT_DIR = os.environ.get("DL_CKPT_DIR", "C:/dl_checkpoints")
VOCAB_PATH = str(ML_DIR / "vocab.json")
LOG_DIR = BASE_DIR / "logs"

CORS_ORIGINS = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
]

MIN_WORDS = 20
