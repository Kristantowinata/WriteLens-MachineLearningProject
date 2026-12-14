from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class AnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=1, description="Text to analyze (min ~20 words)")
    model: Literal["bert", "lstm", "rnn"] = "bert"


class FeatureRange(BaseModel):
    low: float
    high: float


class FeatureResult(BaseModel):
    key: str
    name: str
    description: str
    value: float
    unit: str
    decimals: int
    human_range: FeatureRange
    ai_range: FeatureRange
    scale: FeatureRange
    status: Literal["human", "ai", "ambiguous"]


class InsightResult(BaseModel):
    kind: Literal["warn", "good", "info"]
    text: str


class AnalyzeResponse(BaseModel):
    ai_probability: int
    zone: Literal["human", "ambiguous", "ai"]
    zone_label: str
    zone_description: str
    word_count: int
    sentence_count: int
    char_count: int
    features: List[FeatureResult]
    insights: List[InsightResult]
    model: str
    model_scores: Dict[str, int]
    typo_rate: float
    warnings: List[str]


class FeedbackRequest(BaseModel):
    text: str = Field(..., min_length=1)
    truth: Literal["human", "ai"]
    model: Literal["bert", "lstm", "rnn"] = "bert"
    tester: Optional[str] = ""


class FeedbackResponse(BaseModel):
    saved: bool
    total: int
