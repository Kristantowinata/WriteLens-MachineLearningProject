import os
import json
import pandas as pd

DATA_DIR = "data"
SEED = 42
COLS = ['text', 'label']

OPTIONS = {
    'D': 'DAIGT only',
    'M': 'MAGE only',
    'G': 'DAIGT + MAGE',
    'Gc': 'DAIGT + MAGE, half of each',
}


def load_data():
    essays = pd.read_csv(f"{DATA_DIR}/essays_split.csv")
    mage_train = pd.read_csv(f"{DATA_DIR}/mage_train.csv")
    mage_val = pd.read_csv(f"{DATA_DIR}/mage_val.csv")
    mage_test = pd.read_csv(f"{DATA_DIR}/mage_eval.csv")
    return essays, mage_train, mage_val, mage_test


def half(frame):
    return frame.groupby('label').sample(frac=0.5, random_state=SEED)


def train_set(option, essays, mage_train):
    daigt = essays.loc[essays['split'] == 'train', COLS].assign(origin='daigt')
    mage = mage_train[COLS].assign(origin='mage')
    parts = {'D': [daigt], 'M': [mage], 'G': [daigt, mage], 'Gc': [half(daigt), half(mage)]}[option]
    return pd.concat(parts, ignore_index=True)


def val_set(option, essays, mage_val):
    daigt = essays.loc[essays['split'] == 'val', COLS].assign(origin='daigt')
    mage = mage_val[COLS].assign(origin='mage')
    parts = {'D': [daigt], 'M': [mage], 'G': [daigt, mage], 'Gc': [daigt, mage]}[option]
    return pd.concat(parts, ignore_index=True)


def chosen_option(path="results/dataset_choice.json"):
    if not os.path.exists(path):
        print("dataset_choice.json not found, run 02_data_selection first. Using DAIGT only.")
        return 'D'
    with open(path) as f:
        return json.load(f)['winner']
