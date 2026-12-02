"""Train the final models on all labelled patients and save them to models/ (needed by predict.py).
Usage: python train.py --project "C:\\path\\to\\anemia-ai" """
import argparse, os, sys, joblib, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anemia_lib import *
ap = argparse.ArgumentParser(); ap.add_argument('--project', required=True); a = ap.parse_args()
here = os.path.dirname(os.path.abspath(__file__)); os.makedirs(f'{here}/models', exist_ok=True)
df = load_patients(a.project); rng = np.random.default_rng(1); S = []; X = []
for r in df.itertuples():
    im = load_small(r.img); m = load_gt_mask(r.msk, im.shape[:2]); S.append(sample_pixels(im, m, 300, rng)); X.append(image_features(im, m))
seg = train_segmenter([s[0] for s in S], [s[1] for s in S], 120)
clf = make_classifier().fit(np.array(X), df.y.values)
joblib.dump(seg, f'{here}/models/segmenter.joblib', compress=3); joblib.dump(clf, f'{here}/models/classifier.joblib')
print('saved models/segmenter.joblib and models/classifier.joblib from', len(df), 'patients')
