# API + job runner. Talks to the detect and humanize workers over the compose network; Luna over HTTPS.
FROM node:24-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY contract/package.json contract/
COPY engine/package.json engine/
RUN npm ci --omit=dev --workspace engine --workspace contract --include-workspace-root=false
COPY contract contract
COPY engine engine
COPY workers/humanize/prompt_format.json workers/humanize/prompt_format.json
WORKDIR /app/engine
ENV NODE_ENV=production ENGINE_MODE=gpu DETECT_SPAWN=0 HUMANIZE_SPAWN=0 PYTHON=python3
USER node
EXPOSE 8710
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8710/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/api/server.ts"]
