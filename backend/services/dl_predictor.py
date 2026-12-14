import os
import re
import json

import torch
import torch.nn as nn
from torch.nn.utils.rnn import pack_padded_sequence
from spellchecker import SpellChecker
from transformers import AutoTokenizer, AutoModelForSequenceClassification

from config import DL_CKPT_DIR, VOCAB_PATH

MODELS = ["bert", "lstm", "rnn"]
THRESHOLD = 0.5
CLEAN_TYPO_RATE = 0.0017
RNN_MAX_LEN = 384
BERT_MAX_LEN = 512

TOKEN_RE = re.compile(r"[a-z]+(?:'[a-z]+)?|[.,!?;:]")
WORD_RE = re.compile(r"[a-z]+")

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")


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


_state = {}
_spell = SpellChecker()


def _load():
    if _state:
        return
    with open(VOCAB_PATH) as f:
        itos = json.load(f)
    _state["stoi"] = {w: i for i, w in enumerate(itos)}
    for cell in ["rnn", "lstm"]:
        model = RecurrentClassifier(len(itos), cell=cell)
        model.load_state_dict(torch.load(os.path.join(DL_CKPT_DIR, f"{cell}.pt"), map_location=device))
        _state[cell] = model.to(device).eval()
    bert_dir = os.path.join(DL_CKPT_DIR, "bert")
    _state["bert_tokenizer"] = AutoTokenizer.from_pretrained(bert_dir)
    _state["bert"] = AutoModelForSequenceClassification.from_pretrained(bert_dir).to(device).eval()


def models_available():
    needed = [os.path.join(DL_CKPT_DIR, p) for p in ["rnn.pt", "lstm.pt", "bert"]] + [VOCAB_PATH]
    return all(os.path.exists(p) for p in needed)


def _tokenize(text):
    return TOKEN_RE.findall(text.lower())


def typo_rate(text):
    words = [w for w in WORD_RE.findall(text.lower()) if len(w) > 2]
    if not words:
        return 0.0
    unknown = _spell.unknown(set(words))
    return sum(w in unknown for w in words) / len(words)


@torch.no_grad()
def ai_probability(text, model_name):
    _load()
    if model_name == "bert":
        enc = _state["bert_tokenizer"](text, truncation=True, max_length=BERT_MAX_LEN, return_tensors="pt").to(device)
        logit = _state["bert"](**enc).logits.squeeze()
    else:
        ids = [_state["stoi"].get(w, 1) for w in _tokenize(text)[:RNN_MAX_LEN]] or [1]
        logit = _state[model_name](torch.tensor([ids], device=device), torch.tensor([len(ids)]))
    return torch.sigmoid(logit.float()).item()


def token_count(text, model_name):
    _load()
    if model_name == "bert":
        return len(_state["bert_tokenizer"](text)["input_ids"])
    return len(_tokenize(text))


def warnings_for(text, model_name, prob, rate):
    out = []
    n_words = len(text.split())
    limit = BERT_MAX_LEN if model_name == "bert" else RNN_MAX_LEN
    n_tokens = token_count(text, model_name)
    if n_tokens > limit:
        out.append(f"The text has {n_tokens} tokens and the {model_name.upper()} model only reads the first {limit}, "
                   "so the end of the text was not checked.")
    if rate < CLEAN_TYPO_RATE and prob >= THRESHOLD:
        out.append("This text has almost no spelling mistakes. In testing, human essays this clean were flagged as AI "
                   "about six times more often than messy ones, so this AI score is weaker evidence.")
    if n_words < 150:
        out.append("The text is shorter than any human essay in the training data, so the score may be unreliable.")
    out.append("The models were trained only on English student essays. On other kinds of writing their scores "
               "were close to guessing.")
    return out


def predict_all(text, model_name):
    scores = {name: ai_probability(text, name) for name in MODELS}
    prob = scores[model_name]
    rate = typo_rate(text)
    return {
        "probability": prob,
        "scores": scores,
        "typo_rate": rate,
        "warnings": warnings_for(text, model_name, prob, rate),
    }
