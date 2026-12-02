"""Shared code: image loading, pixel segmenter, Lab features, WHO labels."""
import os, re, json, glob
import numpy as np, cv2, pandas as pd
from scipy import ndimage as ndi

SEG_SIDE = 320  # longest side used for segmentation and colour features


def load_small(path, side=SEG_SIDE):
    """Read an image (fast reduced decode for big photos) and resize so the longest side = side."""
    im = cv2.imread(path, cv2.IMREAD_REDUCED_COLOR_4)
    if im is None:
        raise IOError(path)
    if max(im.shape[:2]) < side * 0.9:  # reduced decode made it too small -> reread full
        im = cv2.imread(path, cv2.IMREAD_COLOR)
    h, w = im.shape[:2]
    s = side / max(h, w)
    return cv2.resize(im, (max(1, round(w * s)), max(1, round(h * s))), interpolation=cv2.INTER_AREA)


def pixel_features(bgr):
    """Per-pixel features for the segmenter. No x/y position (cameras/crops differ between datasets)."""
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    S, V = hsv[..., 1], hsv[..., 2]
    f = [L, a, b, S, V, a - b]
    for s in (2, 6, 16):
        for ch in (L, a, S):
            f.append(cv2.GaussianBlur(ch, (0, 0), s))
    mu = cv2.GaussianBlur(L, (0, 0), 3)
    f.append(np.sqrt(np.maximum(cv2.GaussianBlur(L * L, (0, 0), 3) - mu * mu, 0)))
    gx = cv2.Sobel(L, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(L, cv2.CV_32F, 0, 1, ksize=3)
    f.append(cv2.GaussianBlur(np.hypot(gx, gy), (0, 0), 2))
    # colour relative to whole-image statistics (removes camera/lighting offset)
    f.append(a - np.median(a)); f.append(L - np.median(L)); f.append(S - np.median(S))
    f.append(a - cv2.GaussianBlur(a, (0, 0), 30))
    return np.stack(f, -1).astype(np.float32)


def clean_mask(prob, thr=0.5, min_frac=0.002):
    m = (prob >= thr)
    m = ndi.binary_opening(m, iterations=1)
    m = ndi.binary_closing(m, iterations=2)
    m = ndi.binary_fill_holes(m)
    lab, n = ndi.label(m)
    if n == 0:
        return m
    sizes = ndi.sum(m, lab, range(1, n + 1))
    return lab == (1 + int(np.argmax(sizes)))


def sample_pixels(bgr, mask, n=300, rng=None):
    rng = rng or np.random.default_rng(0)
    F = pixel_features(bgr)
    H, W = mask.shape
    F = F.reshape(H * W, -1); y = mask.reshape(-1).astype(np.uint8)
    pos = np.flatnonzero(y); neg = np.flatnonzero(y == 0)
    # half random, half near the boundary (hard pixels)
    edge = ndi.binary_dilation(mask, iterations=6) ^ ndi.binary_erosion(mask, iterations=6)
    ed = np.flatnonzero(edge.reshape(-1))
    idx = []
    for pool, k in ((pos, n // 4), (neg, n // 4), (ed, n // 2)):
        if len(pool):
            idx.append(rng.choice(pool, size=min(k, len(pool)), replace=False))
    idx = np.concatenate(idx)
    return F[idx], y[idx]


def train_segmenter(Xs, ys, max_iter=200):
    from sklearn.ensemble import HistGradientBoostingClassifier
    X = np.concatenate(Xs); y = np.concatenate(ys)
    clf = HistGradientBoostingClassifier(max_iter=max_iter, learning_rate=0.1, max_leaf_nodes=31,
                                         l2_regularization=1.0, random_state=0)
    clf.fit(X, y)
    return clf


def predict_mask(clf, bgr, thr=0.5):
    F = pixel_features(bgr); H, W = F.shape[:2]
    p = clf.predict_proba(F.reshape(H * W, -1))[:, 1].reshape(H, W)
    return clean_mask(p, thr), p


def iou(a, b):
    u = np.logical_or(a, b).sum()
    return float(np.logical_and(a, b).sum() / u) if u else 1.0


def roi_features(bgr, mask):
    """Median Lab a* and L* of the conjunctiva ROI after removing glare, dark and edge pixels.
    Returns (a_star, L_star, b_star, n_pixels_used)."""
    mask = mask.astype(bool)
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    L, a, b = lab[..., 0], lab[..., 1] - 128.0, lab[..., 2] - 128.0
    size = max(3, int(round(0.04 * np.sqrt(mask.sum() + 1))))
    core = ndi.binary_erosion(mask, iterations=size)
    if core.sum() < 30:
        core = mask
    Lm = L[mask]
    hi = np.percentile(Lm, 97) if Lm.size else 255
    glare = (L > min(hi, 235)) | ((hsv[..., 1] < 40) & (hsv[..., 2] > 200))
    dark = L < max(25, np.percentile(Lm, 3) if Lm.size else 0)
    keep = core & ~glare & ~dark
    if keep.sum() < 30:
        keep = core
    if keep.sum() == 0:
        keep = mask
    return float(np.median(a[keep])), float(np.median(L[keep])), float(np.median(b[keep])), int(keep.sum())


def who_label(hgb, sex):
    thr = 13.0 if str(sex).upper().startswith('M') else 12.0
    return int(float(hgb) < thr)


def load_patients(project):
    """Return DataFrame of patients with image path, mask path, hgb, WHO label (1 = anemic)."""
    df = pd.read_csv(os.path.join(project, 'dataset', 'processed', 'master_dataset.csv'), encoding='utf-8-sig')
    df = df[(df.has_original == True) & (df.has_combined_mask == True) & (df.has_hgb == True)].copy()
    df = df[df.gender.isin(['M', 'F'])]
    df = df[~((df.country == 'Italy') & (df.patient_id <= 10))]  # same exclusion as the earlier scripts
    df['y'] = [who_label(h, g) for h, g in zip(df.hgb, df.gender)]
    df['img'] = [os.path.join(project, p) for p in df.original_image]
    df['msk'] = [os.path.join(project, p) for p in df.combined_mask]
    df['pid'] = df.country + '_' + df.patient_id.astype(str)
    return df.reset_index(drop=True)


def load_gt_mask(path, shape):
    m = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if m.ndim == 3:
        m = m[..., :3].max(-1) if m.shape[2] >= 3 else m[..., 0]
    m = cv2.resize(m, (shape[1], shape[0]), interpolation=cv2.INTER_NEAREST)
    return m > 127 if m.max() > 1 else m > 0


def make_classifier():
    from sklearn.linear_model import LogisticRegression
    from sklearn.preprocessing import StandardScaler
    from sklearn.pipeline import make_pipeline
    return make_pipeline(StandardScaler(), LogisticRegression(C=0.3, class_weight='balanced', max_iter=2000))


FEATURE_NAMES = ['a_med', 'L_med', 'b_med', 'r_chrom', 'g_chrom', 'r_over_g', 'gw_r', 'gw_g', 'gw_b', 'gw_rg',
                 'ref_r', 'ref_g', 'ref_rg', 'a_minus_ref']


def image_features(bgr, mask):
    """14 colour features of the conjunctiva ROI (glare/dark/edge removed): Lab medians (a*, L*, b*), RGB chromaticity,
    grey-world corrected RGB (divided by whole-image mean) and ratios to the colour of the surrounding skin/sclera
    (colour-constancy: cancels camera / lighting offsets)."""
    mask = mask.astype(bool)
    a, L, b, _ = roi_features(bgr, mask)
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    size = max(3, int(round(0.04 * np.sqrt(mask.sum() + 1))))
    core = ndi.binary_erosion(mask, iterations=size)
    if core.sum() < 30: core = mask
    Lc = lab[..., 0]; Lm = Lc[mask]
    keep = core & ~((Lc > min(np.percentile(Lm, 97), 235)) | ((hsv[..., 1] < 40) & (hsv[..., 2] > 200))) & ~(Lc < max(25, np.percentile(Lm, 3)))
    if keep.sum() < 30: keep = core if core.sum() else mask
    rgb = bgr[..., ::-1].astype(np.float32)
    r, g, bl = [float(np.median(rgb[..., c][keep])) for c in range(3)]
    t = r + g + bl + 1e-6
    gm = rgb.reshape(-1, 3).mean(0) + 1e-6
    bg = ~ndi.binary_dilation(mask, iterations=8)
    if bg.sum() > 100:
        bm = np.array([np.median(rgb[..., c][bg]) for c in range(3)]) + 1e-6
        ref = [r / bm[0], g / bm[1], (r / bm[0]) / (g / bm[1] + 1e-6)]
        amr = float(np.median(lab[..., 1][keep]) - 128 - (np.median(lab[..., 1][bg]) - 128))
    else:
        ref = [1.0, 1.0, 1.0]; amr = 0.0
    return [a, L, b, r / t, g / t, r / (g + 1e-6), r / gm[0], g / gm[1], bl / gm[2], (r / gm[0]) / (g / gm[1] + 1e-6)] + ref + [amr]
