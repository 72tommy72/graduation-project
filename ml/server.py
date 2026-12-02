"""Local inference service for the fix4 anemia model (stdlib HTTP server).

Run:  python server.py            (listens on http://127.0.0.1:5000)
POST /predict   body: JSON {"image": "<base64 jpeg/png>"}
  -> {"found": bool, "probability": float|null, "threshold": float}
GET  /health    -> {"ok": true}
Screening aid only (about 80% accurate on test data). Not a diagnosis.
"""
import base64, json, os, sys, tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import joblib, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from anemia_lib import load_small, predict_mask, image_features

THR = float(os.environ.get('ANEMIA_THRESHOLD', '0.4'))  # 0.4 = screening, 0.5 = balanced
HOST = os.environ.get('ML_HOST', '127.0.0.1')
PORT = int(os.environ.get('ML_PORT', '5000'))
SEG = joblib.load(f'{HERE}/models/segmenter.joblib')
CLF = joblib.load(f'{HERE}/models/classifier.joblib')


def predict(raw: bytes):
    fd, path = tempfile.mkstemp(suffix='.img')
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(raw)
        im = load_small(path)
    finally:
        os.unlink(path)
    mask, _ = predict_mask(SEG, im)
    if mask.sum() < 100:
        return {'found': False, 'probability': None, 'threshold': THR}
    p = float(CLF.predict_proba(np.array([image_features(im, mask)]))[0, 1])
    return {'found': True, 'probability': p, 'threshold': THR}


class H(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        b = json.dumps(obj).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

    def do_GET(self):
        self._send(200, {'ok': True}) if self.path == '/health' else self._send(404, {'error': 'not found'})

    def do_POST(self):
        if self.path != '/predict':
            return self._send(404, {'error': 'not found'})
        try:
            n = int(self.headers.get('Content-Length', 0))
            if n <= 0 or n > 15_000_000:
                return self._send(413, {'error': 'bad size'})
            raw = base64.b64decode(json.loads(self.rfile.read(n))['image'])
            self._send(200, predict(raw))
        except Exception as e:  # bad image / bad JSON
            self._send(400, {'error': f'could not analyse image: {type(e).__name__}'})

    def log_message(self, *a):
        pass


if __name__ == '__main__':
    print(f'fix4 model service on http://{HOST}:{PORT} (threshold {THR})')
    ThreadingHTTPServer((HOST, PORT), H).serve_forever()
