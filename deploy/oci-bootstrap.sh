#!/usr/bin/env bash
# ==============================================================================
# Micaella App — Provisionamento Completo para VM Crua na OCI (Oracle Cloud)
# Suporta: Ubuntu / Debian e Oracle Linux / RHEL (x86_64 e ARM64/Ampere)
#
# Uso básico (acesso por IP na porta 80):
#   curl -fsSL https://raw.githubusercontent.com/IanBd00/micaella-app/main/deploy/oci-bootstrap.sh | bash
#
# Uso com domínio próprio + HTTPS automático (Let's Encrypt):
#   curl -fsSL https://raw.githubusercontent.com/IanBd00/micaella-app/main/deploy/oci-bootstrap.sh | DOMAIN=micaella.seudominio.com EMAIL=seu@email.com bash
# ==============================================================================

set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/IanBd00/micaella-app.git}"
APP_DIR="${APP_DIR:-$HOME/micaella-app}"
APP_PORT="${APP_PORT:-3000}"
DOMAIN="${DOMAIN:-}"
EMAIL="${EMAIL:-}"
PUBLIC_IP="${PUBLIC_IP:-$(curl -4 -fsSL --max-time 5 https://ifconfig.me 2>/dev/null || echo "163.176.200.47")}"

log() {
  echo ""
  echo "======================================================================"
  echo "[Micaella OCI] $1"
  echo "======================================================================"
}

if [[ "$EUID" -eq 0 ]]; then
  SUDO=""
else
  SUDO="sudo"
fi

# ------------------------------------------------------------------------------
# 1. Detectar sistema operacional
# ------------------------------------------------------------------------------
if [[ -f /etc/os-release ]]; then
  # shellcheck disable=SC1091
  source /etc/os-release
else
  echo "Erro: não foi possível identificar a distribuição Linux."
  exit 1
fi

OS_FAMILY="unknown"
if [[ "${ID:-}" == "ubuntu" || "${ID:-}" == "debian" || "${ID_LIKE:-}" == *"debian"* ]]; then
  OS_FAMILY="debian"
elif [[ "${ID:-}" == "ol" || "${ID:-}" == "rhel" || "${ID:-}" == "centos" || "${ID:-}" == "rocky" || "${ID_LIKE:-}" == *"rhel"* || "${ID_LIKE:-}" == *"fedora"* ]]; then
  OS_FAMILY="rhel"
else
  echo "Distribuição não suportada automaticamente: ${ID:-desconhecida}"
  exit 1
fi

log "Sistema detectado: ${PRETTY_NAME:-$ID} ($(uname -m)) | IP Público: ${PUBLIC_IP}"

# ------------------------------------------------------------------------------
# 2. Garantir Swap de 2GB se a VM tiver pouca RAM (ex: OCI Always Free 1GB)
# ------------------------------------------------------------------------------
TOTAL_RAM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
TOTAL_SWAP_MB=$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)

if [[ "$TOTAL_RAM_MB" -lt 2500 && "$TOTAL_SWAP_MB" -lt 1024 ]]; then
  log "RAM detectada: ${TOTAL_RAM_MB}MB — criando swapfile de 2GB para garantir build estável do Next.js"
  if [[ ! -f /swapfile ]]; then
    $SUDO fallocate -l 2G /swapfile 2>/dev/null || $SUDO dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
    $SUDO chmod 600 /swapfile
    $SUDO mkswap /swapfile
    $SUDO swapon /swapfile
    if ! grep -q '^/swapfile ' /etc/fstab; then
      echo '/swapfile none swap sw 0 0' | $SUDO tee -a /etc/fstab >/dev/null
    fi
  fi
fi

# ------------------------------------------------------------------------------
# 3. Instalar pacotes do sistema, Node.js 22 LTS, PM2 e Nginx
# ------------------------------------------------------------------------------
log "Instalando pacotes base, Node.js 22 LTS e Nginx..."

if [[ "$OS_FAMILY" == "debian" ]]; then
  export DEBIAN_FRONTEND=noninteractive
  $SUDO apt-get update -y
  $SUDO apt-get install -y \
    curl git ca-certificates gnupg openssl build-essential python3 \
    sqlite3 nginx iptables-persistent netfilter-persistent

  if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1 || [[ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]]; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO -E bash -
    $SUDO apt-get install -y nodejs
  fi
else
  PKG_MGR="dnf"
  command -v dnf >/dev/null 2>&1 || PKG_MGR="yum"
  $SUDO $PKG_MGR install -y \
    curl git ca-certificates openssl gcc-c++ make python3 sqlite nginx firewalld policycoreutils-python-utils || true

  if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1 || [[ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]]; then
    $SUDO $PKG_MGR module reset -y nodejs 2>/dev/null || true
    curl -fsSL https://rpm.nodesource.com/setup_22.x | $SUDO bash -
    $SUDO $PKG_MGR install -y nodejs
  fi
fi

# Garante que /usr/local/bin e o diretório do node estejam no PATH (evita erro sudo: npm: command not found)
export PATH="/usr/local/bin:/usr/bin:$PATH"
NODE_BIN="$(command -v node)"
NPM_BIN="$(command -v npm)"
NODE_DIR="$(dirname "$NODE_BIN")"
export PATH="${NODE_DIR}:${PATH}"

echo "Node: $($NODE_BIN -v) ($NODE_BIN) | npm: $($NPM_BIN -v) ($NPM_BIN)"

if ! command -v pm2 >/dev/null 2>&1; then
  log "Instalando PM2 globalmente..."
  $SUDO env "PATH=${NODE_DIR}:/usr/local/bin:/usr/bin:/bin" "$NPM_BIN" install -g pm2
fi

PM2_BIN="$(command -v pm2 || echo "${NODE_DIR}/pm2")"
if [[ ! -x "$PM2_BIN" ]]; then
  PM2_BIN="/usr/local/bin/pm2"
fi

# ------------------------------------------------------------------------------
# 4. Clonar ou atualizar o repositório
# ------------------------------------------------------------------------------
log "Baixando código de ${REPO_URL} em ${APP_DIR}..."

if [[ -d "${APP_DIR}/.git" ]]; then
  git -C "$APP_DIR" fetch origin
  git -C "$APP_DIR" reset --hard origin/main
else
  git clone "$REPO_URL" "$APP_DIR"
fi

cd "$APP_DIR"

# ------------------------------------------------------------------------------
# 5. Configurar variáveis de ambiente (.env) preservando segredos existentes
# ------------------------------------------------------------------------------
if [[ -n "$DOMAIN" ]]; then
  APP_BASE_URL="https://${DOMAIN}"
else
  APP_BASE_URL="http://${PUBLIC_IP}"
fi

if [[ ! -f .env ]]; then
  log "Gerando arquivo .env inicial (${APP_BASE_URL})..."
  ENC_KEY=$(openssl rand -hex 32)
  cat > .env <<EOF
DATABASE_URL="file:./dev.db"
NEXT_PUBLIC_APP_URL="${APP_BASE_URL}"
APP_ENCRYPTION_KEY="${ENC_KEY}"

# Integração oficial Canva REST API (opcional - fallback link/PDF já funciona sem)
CANVA_CLIENT_ID=""
CANVA_CLIENT_SECRET=""
CANVA_REDIRECT_URI="${APP_BASE_URL}/api/integrations/canva/callback"

# Geração de Flashcards por IA (opcional - modo manual e heurístico já funcionam sem)
GEMINI_API_KEY=""
GEMINI_MODEL="gemini-2.5-flash"
OPENAI_API_KEY=""
OPENAI_MODEL="gpt-4o-mini"
EOF
  chmod 600 .env
else
  log "Arquivo .env já existe — preservando configurações atuais."
fi

# ------------------------------------------------------------------------------
# 6. Instalar dependências Node, gerar Prisma, inicializar SQLite e fazer build
# ------------------------------------------------------------------------------
log "Instalando dependências npm e compilando produção (Next.js + Prisma)..."

npm install --no-audit --no-fund
npm rebuild prisma @prisma/client @prisma/engines --ignore-scripts=false 2>/dev/null || true

npx prisma generate
npx prisma db push
npm run db:seed

NODE_OPTIONS="--max-old-space-size=1536" npm run build

# ------------------------------------------------------------------------------
# 7. Subir aplicação com PM2 e habilitar início automático no boot
# ------------------------------------------------------------------------------
log "Configurando serviço PM2 (micaella-app na porta ${APP_PORT})..."

"$PM2_BIN" delete micaella-app >/dev/null 2>&1 || true
"$PM2_BIN" start "$NPM_BIN" --name "micaella-app" -- start -- -H 127.0.0.1 -p "${APP_PORT}"
"$PM2_BIN" save

# Configura systemd startup sem precisar copiar/colar comando manualmente
STARTUP_CMD=$("$PM2_BIN" startup systemd -u "$USER" --hp "$HOME" | grep -E "sudo .*pm2" | tail -n 1 || true)
if [[ -n "$STARTUP_CMD" ]]; then
  eval "$STARTUP_CMD" || true
  "$PM2_BIN" save
fi

# ------------------------------------------------------------------------------
# 8. Configurar Nginx como Reverse Proxy (Porta 80 -> 127.0.0.1:3000)
# ------------------------------------------------------------------------------
log "Configurando Nginx como Proxy Reverso..."

SERVER_NAME="${DOMAIN:-_}"

NGINX_SITE_CONF="server {
    listen 80;
    listen [::]:80;
    server_name ${SERVER_NAME};

    client_max_body_size 25M;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;

    location / {
        proxy_pass http://127.0.0.1:${APP_PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;
        proxy_read_timeout 120s;
    }
}
"

if [[ "$OS_FAMILY" == "debian" ]]; then
  echo "$NGINX_SITE_CONF" | $SUDO tee /etc/nginx/sites-available/micaella-app >/dev/null
  $SUDO ln -sf /etc/nginx/sites-available/micaella-app /etc/nginx/sites-enabled/micaella-app
  $SUDO rm -f /etc/nginx/sites-enabled/default
else
  # No Oracle Linux / RHEL, desativa bloco default na porta 80 se existir em nginx.conf
  if grep -q "listen       80;" /etc/nginx/nginx.conf 2>/dev/null; then
    $SUDO cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak
    $SUDO python3 -c '
p = "/etc/nginx/nginx.conf"
txt = open(p).read()
idx = txt.find("    server {")
if idx != -1:
    end = txt.find("\n    }", idx)
    if end != -1:
        txt = txt[:idx] + "    # default server disabled by micaella-app\n" + txt[end+6:]
        open(p, "w").write(txt)
'
  fi
  echo "$NGINX_SITE_CONF" | $SUDO tee /etc/nginx/conf.d/micaella-app.conf >/dev/null
  # Permite Nginx fazer proxy para localhost sob SELinux
  if command -v setsebool >/dev/null 2>&1; then
    $SUDO setsebool -P httpd_can_network_connect 1 || true
  fi
fi

$SUDO nginx -t
$SUDO systemctl enable nginx
$SUDO systemctl restart nginx

# ------------------------------------------------------------------------------
# 9. Liberar portas 80 e 443 no firewall interno da VM OCI
# ------------------------------------------------------------------------------
log "Configurando firewall interno da VM (portas 80 e 443)..."

if [[ "$OS_FAMILY" == "debian" ]]; then
  # Em imagens Ubuntu da OCI, há uma regra REJECT no iptables; inserimos antes dela
  for PORT in 80 443; do
    if ! $SUDO iptables -C INPUT -p tcp --dport "$PORT" -m state --state NEW -j ACCEPT 2>/dev/null; then
      $SUDO iptables -I INPUT 1 -p tcp --dport "$PORT" -m state --state NEW -j ACCEPT
    fi
  done
  $SUDO netfilter-persistent save || true

  if command -v ufw >/dev/null 2>&1 && $SUDO ufw status | grep -q "Status: active"; then
    $SUDO ufw allow 80/tcp || true
    $SUDO ufw allow 443/tcp || true
  fi
else
  $SUDO systemctl enable --now firewalld || true
  $SUDO firewall-cmd --permanent --add-service=http || true
  $SUDO firewall-cmd --permanent --add-service=https || true
  $SUDO firewall-cmd --reload || true
fi

# ------------------------------------------------------------------------------
# 10. HTTPS automático via Let's Encrypt (apenas se DOMAIN foi informado)
# ------------------------------------------------------------------------------
if [[ -n "$DOMAIN" ]]; then
  log "Configurando HTTPS automático (Let's Encrypt) para ${DOMAIN}..."
  if [[ "$OS_FAMILY" == "debian" ]]; then
    $SUDO apt-get install -y certbot python3-certbot-nginx
  else
    $SUDO $PKG_MGR install -y epel-release || true
    $SUDO $PKG_MGR install -y certbot python3-certbot-nginx || true
  fi

  if [[ -n "$EMAIL" ]]; then
    $SUDO certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect || true
  else
    $SUDO certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect || true
  fi
fi

# ------------------------------------------------------------------------------
# 11. Health Check final
# ------------------------------------------------------------------------------
log "Validando saúde do servidor..."

READY=0
for _ in $(seq 1 25); do
  if curl -fsS "http://127.0.0.1/api/modules" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 1
done

echo ""
if [[ "$READY" -eq 1 ]]; then
  echo "======================================================================"
  echo "  MICAELLA APP NO AR COM SUCESSO!"
  echo "======================================================================"
  echo "  URL de acesso:     ${APP_BASE_URL}"
  echo "  Diretório do app:  ${APP_DIR}"
  echo "  Logs em tempo real: pm2 logs micaella-app"
  echo "  Atualizar futuro:   bash ${APP_DIR}/deploy/update.sh"
  echo ""
  echo "  IMPORTANTE NO CONSOLE DA OCI (Oracle Cloud):"
  echo "  Garanta que a Security List da sua VCN/Subnet tenha Ingress Rule TCP"
  echo "  liberando a porta 80 (e 443 se usar HTTPS) para 0.0.0.0/0."
  echo "======================================================================"
else
  echo "Aviso: Nginx/PM2 subiram, mas o health check não respondeu em 25s."
  echo "Verifique os logs com: pm2 logs micaella-app --lines 50"
  exit 1
fi
