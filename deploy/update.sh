#!/usr/bin/env bash
# Atualiza o Micaella App na VM OCI preservando o banco SQLite e o .env
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/micaella-app}"
cd "$APP_DIR"

echo "[Micaella OCI] Baixando últimas alterações do GitHub..."
git pull --ff-only origin main

echo "[Micaella OCI] Atualizando dependências e banco Prisma..."
npm install --no-audit --no-fund
npm rebuild prisma @prisma/client @prisma/engines --ignore-scripts=false 2>/dev/null || true
npx prisma generate
npx prisma db push

echo "[Micaella OCI] Gerando novo build de produção..."
NODE_OPTIONS="--max-old-space-size=1536" npm run build

echo "[Micaella OCI] Recarregando aplicação no PM2..."
pm2 reload micaella-app || pm2 restart micaella-app

echo "[Micaella OCI] Atualização concluída com sucesso!"
