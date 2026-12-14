const API_BASE =
  import.meta.env.MODE === 'production' ? '' : 'http://localhost:8000';

async function post(path, body) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const detail = Array.isArray(err.detail) ? err.detail[0]?.msg : err.detail;
    throw new Error(detail || 'Request failed');
  }
  return response.json();
}

export async function analyzeText(text, model = 'bert') {
  const data = await post('/api/analyze', { text, model });

  // Map snake_case API response to camelCase frontend format
  return {
    aiProb: data.ai_probability,
    wordCount: data.word_count,
    sentenceCount: data.sentence_count,
    charCount: data.char_count,
    features: data.features.map(f => ({
      key: f.key,
      name: f.name,
      desc: f.description,
      value: f.value,
      unit: f.unit,
      decimals: f.decimals,
      human: [f.human_range.low, f.human_range.high],
      ai: [f.ai_range.low, f.ai_range.high],
      scale: [f.scale.low, f.scale.high],
    })),
    insights: data.insights,
    zone: data.zone,
    zoneLabel: data.zone_label,
    zoneDesc: data.zone_description,
    model: data.model,
    modelScores: data.model_scores,
    typoRate: data.typo_rate,
    warnings: data.warnings || [],
  };
}

export async function saveFeedback(text, truth, model, tester) {
  return post('/api/feedback', { text, truth, model, tester });
}
