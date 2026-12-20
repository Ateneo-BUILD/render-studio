# ── Stage 1: build the Vite frontend ────────────────────────────────────────
FROM node:20-bookworm-slim AS frontend
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG CACHE_BUST=1
RUN npm run build

# ── Stage 2: production runtime (Node.js + Python + Manim) ──────────────────
FROM node:20-bookworm

# Install Python, Manim system deps, media libraries, LaTeX, and fonts
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3-venv \
    python3-dev \
    ffmpeg \
    libcairo2-dev \
    libpango1.0-dev \
    pkg-config \
    texlive-latex-base \
    texlive-latex-extra \
    texlive-fonts-recommended \
    texlive-science \
    dvisvgm \
    cm-super \
    # Fonts for Manim Text() — sans-serif, serif, mono, CJK basics
    fonts-open-sans \
    fonts-roboto-unhinted \
    fonts-lato \
    fonts-liberation \
    fonts-dejavu \
    fonts-freefont-ttf \
    fonts-urw-base35 \
    fonts-noto-core \
    fonts-noto-mono \
    && fc-cache -fv \
    && rm -rf /var/lib/apt/lists/*

# Install Manim + PPTX extractor deps in an isolated virtualenv
RUN python3 -m venv /opt/manim \
    && /opt/manim/bin/pip install --no-cache-dir "manim>=0.18.0" pandas matplotlib scipy \
       python-pptx Pillow

# Copy the built application
WORKDIR /app
COPY --from=frontend /app/node_modules ./node_modules
COPY --from=frontend /app/dist ./dist
COPY package.json server.js driveStorage.js localStorage.js pdc.js pdc-corrections.json story.js aqseries.js videoboard.js pptx_extractor.py ./
COPY maps/ ./maps/

ENV NODE_ENV=production
CMD ["node", "server.js"]
