"""Predict anemia from one conjunctiva photo.  python predict.py photo.jpg [--save-overlay out.jpg]"""
import argparse, os, sys, joblib, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anemia_lib import *
ap = argparse.ArgumentParser(); ap.add_argument('image'); ap.add_argument('--save-overlay'); ap.add_argument('--thr', type=float, default=0.4, help='decision threshold (default 0.4 = screening: catches more anemic patients; 0.5 = balanced)'); a = ap.parse_args()
here = os.path.dirname(os.path.abspath(__file__))
seg = joblib.load(f'{here}/models/segmenter.joblib'); clf = joblib.load(f'{here}/models/classifier.joblib')
im = load_small(a.image); mask, _ = predict_mask(seg, im)
if mask.sum() < 100: print('Could not find the conjunctiva in this photo (use a close-up of the pulled-down lower eyelid).'); sys.exit(1)
p = float(clf.predict_proba(np.array([image_features(im, mask)]))[0, 1])
print(f'probability of anemia: {p:.2f}  ->  {"ANEMIC" if p >= a.thr else "NOT anemic"}')
print('(screening aid only, about 80% accurate on test data; not a replacement for a CBC test)')
if a.save_overlay:
    o = im.copy(); o[mask] = (0.5 * o[mask] + 0.5 * np.array([0, 255, 0])).astype(np.uint8); cv2.imwrite(a.save_overlay, o)
