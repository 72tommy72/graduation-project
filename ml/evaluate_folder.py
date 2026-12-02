"""Evaluate the anemia model on the whole image folder (all patients with Hgb).
Usage:
  python evaluate_folder.py --project "C:\\path\\to\\anemia-ai"                 # hand-drawn masks
  python evaluate_folder.py --project "C:\\path\\to\\anemia-ai" --masks auto    # automatic segmenter (honest end-to-end)
Every prediction is out-of-sample (patient-level cross-validation; the segmenter never sees the patient it segments)."""
import argparse, os, sys, time
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anemia_lib import *
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.metrics import roc_auc_score, confusion_matrix

ap = argparse.ArgumentParser()
ap.add_argument('--project', required=True); ap.add_argument('--masks', choices=['gt', 'auto'], default='gt')
ap.add_argument('--repeats', type=int, default=5); ap.add_argument('--thr', type=float, default=0.5, help='decision threshold (try 0.4 for screening)')
args = ap.parse_args()
here = os.path.dirname(os.path.abspath(__file__)); os.makedirs(f'{here}/results', exist_ok=True)
t0 = time.time()
df = load_patients(args.project); y = df.y.values
print(f'{len(df)} patients  (anemic {y.sum()}, not anemic {(1 - y).sum()})  WHO label: Hgb<13 men, <12 women')
imgs, gts = [], []
for r in df.itertuples():
    im = load_small(r.img); imgs.append(im); gts.append(load_gt_mask(r.msk, im.shape[:2]))
if args.masks == 'gt':
    masks = gts
else:
    print('training segmenter out-of-fold (5 folds, patient-level) ...', flush=True)
    rng = np.random.default_rng(1); S = [sample_pixels(im, m, 300, rng) for im, m in zip(imgs, gts)]
    masks = [None] * len(df)
    for f, (tr, te) in enumerate(StratifiedKFold(5, shuffle=True, random_state=0).split(np.zeros(len(y)), y)):
        clf = train_segmenter([S[i][0] for i in tr], [S[i][1] for i in tr], 120)
        for i in te: masks[i] = predict_mask(clf, imgs[i])[0]
        print(f'  segmenter fold {f + 1}/5 done ({time.time() - t0:.0f}s)', flush=True)
    ious = np.array([iou(m, g) for m, g in zip(masks, gts)])
    print(f'segmenter IoU vs your hand masks: mean {ious.mean():.3f}  median {np.median(ious):.3f}')
X = np.array([image_features(im, m) for im, m in zip(imgs, masks)])
country = df.country.values

def report(name, yt, p, thr=args.thr):
    pr = (p >= thr).astype(int); tn, fp, fn, tp = confusion_matrix(yt, pr, labels=[0, 1]).ravel()
    auc = roc_auc_score(yt, p) if len(set(yt)) > 1 else float('nan')
    print(f'{name:34s} acc {(pr == yt).mean():.3f}  sens {tp / max(tp + fn, 1):.3f}  spec {tn / max(tn + fp, 1):.3f}  AUC {auc:.3f}   (TN {tn} FP {fp} FN {fn} TP {tp})')
    return pr

P = []
for rep in range(args.repeats):
    P.append(cross_val_predict(make_classifier(), X, y, cv=StratifiedKFold(5, shuffle=True, random_state=rep), method='predict_proba')[:, 1])
print(f'\n=== Pooled, {args.repeats}x repeated 5-fold CV (mean over repeats) ===')
accs = [((p >= args.thr) == y).mean() for p in P]; aucs = [roc_auc_score(y, p) for p in P]
cm = np.mean([confusion_matrix(y, p >= args.thr, labels=[0, 1]) for p in P], 0)
tn, fp, fn, tp = cm.ravel()
print(f'accuracy {np.mean(accs):.3f} (+-{np.std(accs):.3f})  sensitivity {tp / (tp + fn):.3f}  specificity {tn / (tn + fp):.3f}  AUC {np.mean(aucs):.3f}')
print('confusion matrix (rows = truth, cols = predicted; averaged over repeats):')
print(f'                 pred NOT anemic   pred ANEMIC\n  truth NOT anemic   {tn:7.1f}          {fp:7.1f}\n  truth ANEMIC       {fn:7.1f}          {tp:7.1f}')
pm = np.mean(P, 0)
print('\n=== Per country (same predictions) ===')
for c in ('India', 'Italy'): report(c, y[country == c], pm[country == c])
print('\n=== Train on one country, test on the other ===')
for a, b in (('India', 'Italy'), ('Italy', 'India')):
    m = make_classifier().fit(X[country == a], y[country == a]); report(f'train {a} -> test {b}', y[country == b], m.predict_proba(X[country == b])[:, 1])
pr = (pm >= args.thr).astype(int); bad = np.flatnonzero(pr != y)
print(f'\n=== Misclassified patients: {len(bad)} of {len(y)} ({100 * len(bad) / len(y):.1f}%) ===')
rows = []
for i in bad:
    kind = 'MISSED anemia' if y[i] == 1 else 'FALSE ALARM'
    rows.append(dict(patient=df.pid[i], error=kind, hgb=df.hgb[i], sex=df.gender[i], age=df.age[i], prob_anemic=round(pm[i], 3)))
bd = pd.DataFrame(rows).sort_values(['error', 'patient']); print(bd.to_string(index=False))
tag = args.masks
bd.to_csv(f'{here}/results/misclassified_{tag}.csv', index=False)
pd.DataFrame(dict(patient=df.pid, country=country, hgb=df.hgb, sex=df.gender, true_anemic=y, prob_anemic=pm.round(4), pred=pr)).to_csv(f'{here}/results/predictions_{tag}.csv', index=False)
print(f'\nsaved results/predictions_{tag}.csv and results/misclassified_{tag}.csv   (total {time.time() - t0:.0f}s)')
