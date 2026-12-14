import csv
import re
from datetime import datetime

from fastapi import APIRouter, HTTPException

from config import LOG_DIR
from models.schemas import AnalyzeRequest, AnalyzeResponse, FeedbackRequest, FeedbackResponse
from services.feature_extractor import extract_features
from services.predictor import predict
from services.insight_generator import generate_insights
from services import dl_predictor

router = APIRouter()

ZONES = [
    (35, "human", "Likely human", "The model sees this text as closer to the human essays it was trained on."),
    (65, "ambiguous", "Ambiguous zone", "The model is not sure. Clean or formal human writing often lands here."),
    (101, "ai", "AI-like patterns", "The model sees this text as closer to the AI essays it was trained on."),
]


def _zone(ai_prob):
    for limit, zone, label, desc in ZONES:
        if ai_prob < limit:
            return zone, label, desc


def _check_length(text):
    if len(text.split()) < 20:
        raise HTTPException(status_code=400, detail="Text must contain at least 20 words")


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_text(request: AnalyzeRequest):
    text = request.text.strip()
    _check_length(text)

    features, all_values = extract_features(text)
    if all_values is None:
        raise HTTPException(status_code=400, detail="Could not extract features from text")

    if dl_predictor.models_available():
        result = dl_predictor.predict_all(text, request.model)
        ai_prob = round(result["probability"] * 100)
        zone, zone_label, zone_desc = _zone(ai_prob)
        model_used = request.model
        model_scores = {k: round(v * 100) for k, v in result["scores"].items()}
        typo = result["typo_rate"]
        warnings = result["warnings"]
    else:
        try:
            gb = predict(features, all_values)
        except Exception:
            gb = predict(features)
        ai_prob, zone, zone_label, zone_desc = gb["ai_probability"], gb["zone"], gb["zone_label"], gb["zone_description"]
        model_used = "gb"
        model_scores = {"gb": ai_prob}
        typo = dl_predictor.typo_rate(text)
        warnings = ["Deep learning checkpoints were not found, so the older stylometric model was used."]

    words = text.split()
    sentences = [s.strip() for s in re.split(r'[.!?]+(?:\s|$)', text) if s.strip()]

    return AnalyzeResponse(
        ai_probability=ai_prob,
        zone=zone,
        zone_label=zone_label,
        zone_description=zone_desc,
        word_count=len(words),
        sentence_count=len(sentences),
        char_count=len(text),
        features=features,
        insights=generate_insights(features),
        model=model_used,
        model_scores=model_scores,
        typo_rate=round(typo, 4),
        warnings=warnings,
    )


@router.post("/feedback", response_model=FeedbackResponse)
async def save_feedback(request: FeedbackRequest):
    text = request.text.strip()
    _check_length(text)
    if not dl_predictor.models_available():
        raise HTTPException(status_code=503, detail="Deep learning models are not loaded")

    result = dl_predictor.predict_all(text, request.model)
    row = {
        "time": datetime.now().isoformat(timespec="seconds"),
        "tester": request.tester or "",
        "truth": request.truth,
        "chosen_model": request.model,
        "words": len(text.split()),
        "typo_rate": round(result["typo_rate"], 4),
        **{f"prob_{k}": round(v, 4) for k, v in result["scores"].items()},
        "text": text,
    }

    LOG_DIR.mkdir(exist_ok=True)
    path = LOG_DIR / "user_tests.csv"
    new_file = not path.exists()
    with open(path, "a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(row.keys()))
        if new_file:
            writer.writeheader()
        writer.writerow(row)
    with open(path, newline="", encoding="utf-8") as f:
        total = sum(1 for _ in csv.DictReader(f))
    return FeedbackResponse(saved=True, total=total)
