import os
import re
import csv
import json
from datetime import datetime

import torch
import torch.nn as nn
import pandas as pd
import gradio as gr
from torch.nn.utils.rnn import pack_padded_sequence
from spellchecker import SpellChecker
from transformers import AutoTokenizer, AutoModelForSequenceClassification

CKPT_DIR = "C:/dl_checkpoints"
VOCAB_PATH = "results/vocab.json"
LOG_PATH = "results/user_tests.csv"
THRESHOLD = 0.5
CLEAN_TYPO_RATE = 0.0017
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

TOKEN_RE = re.compile(r"[a-z]+(?:'[a-z]+)?|[.,!?;:]")
WORD_RE = re.compile(r"[a-z]+")
RNN_MAX_LEN = 384
BERT_MAX_LEN = 512


class RecurrentClassifier(nn.Module):
    def __init__(self, vocab_size, cell='lstm', embed_dim=128, hidden_dim=128, dropout=0.3):
        super().__init__()
        self.embedding = nn.Embedding(vocab_size, embed_dim, padding_idx=0)
        rnn_cls = nn.LSTM if cell == 'lstm' else nn.RNN
        self.rnn = rnn_cls(embed_dim, hidden_dim, batch_first=True, bidirectional=True)
        self.dropout = nn.Dropout(dropout)
        self.fc = nn.Linear(hidden_dim * 2, 1)

    def forward(self, x, lengths):
        emb = self.dropout(self.embedding(x))
        packed = pack_padded_sequence(emb, lengths.cpu(), batch_first=True, enforce_sorted=False)
        _, h = self.rnn(packed)
        if isinstance(h, tuple):
            h = h[0]
        h = torch.cat([h[-2], h[-1]], dim=1)
        return self.fc(self.dropout(h)).squeeze(1)


with open(VOCAB_PATH) as f:
    itos = json.load(f)
stoi = {w: i for i, w in enumerate(itos)}
spell = SpellChecker()


def tokenize(text):
    return TOKEN_RE.findall(text.lower())


def typo_rate(text):
    words = [w for w in WORD_RE.findall(text.lower()) if len(w) > 2]
    if not words:
        return 0.0
    unknown = spell.unknown(set(words))
    return sum(w in unknown for w in words) / len(words)


def load_recurrent(cell):
    model = RecurrentClassifier(len(itos), cell=cell)
    model.load_state_dict(torch.load(f"{CKPT_DIR}/{cell}.pt", map_location=device))
    return model.to(device).eval()


print("loading models on", device)
recurrent = {"RNN": load_recurrent('rnn'), "LSTM": load_recurrent('lstm')}
bert_tokenizer = AutoTokenizer.from_pretrained(f"{CKPT_DIR}/bert")
bert = AutoModelForSequenceClassification.from_pretrained(f"{CKPT_DIR}/bert").to(device).eval()
MODELS = ["BERT", "LSTM", "RNN"]


@torch.no_grad()
def ai_probability(text, model_name):
    if model_name == "BERT":
        enc = bert_tokenizer(text, truncation=True, max_length=BERT_MAX_LEN, return_tensors='pt').to(device)
        logit = bert(**enc).logits.squeeze()
    else:
        ids = [stoi.get(w, 1) for w in tokenize(text)[:RNN_MAX_LEN]] or [1]
        logit = recurrent[model_name](torch.tensor([ids], device=device), torch.tensor([len(ids)]))
    return torch.sigmoid(logit.float()).item()


def notes_for(text, model_name, prob):
    notes = []
    n_words = len(text.split())
    rate = typo_rate(text)
    notes.append(f"**{n_words} words**, {rate * 100:.1f}% of them misspelled.")

    if model_name == "BERT":
        n_tokens = len(bert_tokenizer(text)['input_ids'])
        if n_tokens > BERT_MAX_LEN:
            notes.append(f"The text has {n_tokens} BERT tokens, only the first {BERT_MAX_LEN} were read.")
    else:
        n_tokens = len(tokenize(text))
        if n_tokens > RNN_MAX_LEN:
            notes.append(f"The text has {n_tokens} tokens, only the first {RNN_MAX_LEN} were read.")

    if rate < CLEAN_TYPO_RATE and prob >= THRESHOLD:
        notes.append("This text has almost no spelling mistakes. In testing, human essays this clean were "
                     "flagged as AI about six times more often than messy ones, so this AI score is weaker evidence.")
    if n_words < 150:
        notes.append("The text is shorter than any human essay in the training data, the score may be unreliable.")

    notes.append("The models were trained only on English student essays. On other kinds of writing their "
                 "scores were close to guessing. Treat the result as a reason to look closer, not as proof.")
    return "\n\n".join(notes)


def analyze(text, model_name):
    text = (text or "").strip()
    if len(text.split()) < 20:
        return None, "Paste an essay of at least 20 words."
    prob = ai_probability(text, model_name)
    verdict = "AI-generated" if prob >= THRESHOLD else "Human-written"
    header = f"### {model_name} says {verdict} ({prob * 100:.1f}% AI)\n\n"
    return {"AI-generated": prob, "Human-written": 1 - prob}, header + notes_for(text, model_name, prob)


def compare(text):
    text = (text or "").strip()
    if len(text.split()) < 20:
        return pd.DataFrame(columns=["model", "AI probability", "verdict"])
    rows = []
    for name in MODELS:
        prob = ai_probability(text, name)
        rows.append({"model": name, "AI probability": round(prob, 4),
                     "verdict": "AI-generated" if prob >= THRESHOLD else "Human-written"})
    return pd.DataFrame(rows)


def save_test(text, model_name, truth, tester):
    text = (text or "").strip()
    if len(text.split()) < 20:
        return "Nothing saved, paste an essay first."
    if truth not in ("Human", "AI"):
        return "Nothing saved, choose who really wrote the text."
    probs = {name: ai_probability(text, name) for name in MODELS}
    row = {
        "time": datetime.now().isoformat(timespec='seconds'),
        "tester": tester or "",
        "truth": truth,
        "words": len(text.split()),
        "typo_rate": round(typo_rate(text), 4),
        "chosen_model": model_name,
        **{f"prob_{k.lower()}": round(v, 4) for k, v in probs.items()},
        "text": text,
    }
    new_file = not os.path.exists(LOG_PATH)
    with open(LOG_PATH, "a", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(row.keys()))
        if new_file:
            writer.writeheader()
        writer.writerow(row)
    with open(LOG_PATH, newline="", encoding="utf-8") as f:
        n = sum(1 for _ in csv.DictReader(f))
    return f"Saved. {n} test results in {LOG_PATH}."


with gr.Blocks(title="AI Essay Detector") as demo:
    gr.Markdown("# AI Essay Detector\n"
                "Paste an English essay to check whether it looks human-written or AI-generated. "
                "Three models are available, a plain RNN and an LSTM trained from scratch, and a fine-tuned BERT.")
    with gr.Row():
        with gr.Column(scale=3):
            essay = gr.Textbox(label="Essay", lines=16, placeholder="Paste the essay here...")
            model_choice = gr.Radio(MODELS, value="BERT", label="Model")
            with gr.Row():
                check_btn = gr.Button("Check", variant="primary")
                compare_btn = gr.Button("Compare all models")
        with gr.Column(scale=2):
            result = gr.Label(label="Prediction", num_top_classes=2)
            details = gr.Markdown()
            table = gr.Dataframe(label="All models", interactive=False)

    with gr.Accordion("User testing, save this result", open=False):
        gr.Markdown("Fill this in when you know who really wrote the text. Every saved row keeps the scores "
                    "of all three models, so the results can be analysed later.")
        with gr.Row():
            truth = gr.Radio(["Human", "AI"], label="Who really wrote it?")
            tester = gr.Textbox(label="Tester name (optional)")
        save_btn = gr.Button("Save result")
        save_msg = gr.Markdown()

    check_btn.click(analyze, inputs=[essay, model_choice], outputs=[result, details])
    compare_btn.click(compare, inputs=essay, outputs=table)
    save_btn.click(save_test, inputs=[essay, model_choice, truth, tester], outputs=save_msg)


if __name__ == "__main__":
    demo.launch()
