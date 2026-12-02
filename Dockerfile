# syntax=docker/dockerfile:1

# All-in-one image for free hosting (Render/Railway): frontend + backend + ML model
# in one container. The ML server stays on 127.0.0.1 and is never exposed.

# ---- 1) build the frontend --------------------------------------------------------
FROM node:24-bookworm-slim AS frontend-build
WORKDIR /fe
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install --no-audit --no-fund && npm cache clean --force
COPY frontend/ ./
RUN npm run build

# ---- 2) backend production dependencies -------------------------------------------
FROM node:24-bookworm-slim AS backend-deps
WORKDIR /be
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# ---- 3) runtime: Node + Python (for the fix4 model) --------------------------------
FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Python virtualenv with the pinned model requirements (scikit-learn 1.7.2)
WORKDIR /app/ml
COPY ml/requirements.txt ./
RUN python3 -m venv /opt/ml-venv \
 && /opt/ml-venv/bin/pip install --no-cache-dir -r requirements.txt
COPY ml/server.py ml/anemia_lib.py ./
COPY ml/models ./models

# Backend
WORKDIR /app/backend
COPY --from=backend-deps /be/node_modules ./node_modules
COPY backend/package.json ./
COPY backend/src ./src

# Frontend (built assets + the tiny static/proxy server, stdlib only)
WORKDIR /app/frontend
COPY --from=frontend-build /fe/dist ./dist
COPY frontend/server.js ./

WORKDIR /app
COPY start.sh ./
RUN chmod +x start.sh

# Render/Railway set PORT; the frontend server listens on it and proxies /api
# to the backend on 127.0.0.1:3000, so the browser sees one origin.
ENV PORT=3000 \
    API_URL=http://127.0.0.1:3000 \
    MODEL_PROVIDER=local \
    LOCAL_MODEL_URL=http://127.0.0.1:5000 \
    ML_HOST=127.0.0.1 \
    ML_PORT=5000

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["./start.sh"]
