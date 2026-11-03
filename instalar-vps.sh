#!/usr/bin/env bash
# Instala e liga o ReelFlow numa VPS Ubuntu/Debian.
# Uso (dentro da pasta do projeto):   bash instalar-vps.sh
# Para trocar a senha depois:          APP_SENHA=novasenha bash instalar-vps.sh
set -e
cd "$(dirname "$0")"

echo "==> Instalando ffmpeg (se faltar)"
command -v ffmpeg >/dev/null || { sudo apt-get update && sudo apt-get install -y ffmpeg; }

echo "==> Conferindo Node.js (precisa da versão 18 ou mais nova)"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "==> Instalando dependências"
npm install --omit=dev

echo "==> Instalando pm2 (mantém o ReelFlow ligado e religa sozinho)"
command -v pm2 >/dev/null || sudo npm install -g pm2

if [ -z "$APP_SENHA" ]; then
  read -rsp "Escolha uma senha para entrar no painel: " APP_SENHA; echo
fi
PORTA="${PORTA:-3000}"

pm2 delete reelflow >/dev/null 2>&1 || true
APP_SENHA="$APP_SENHA" PORTA="$PORTA" pm2 start server.js --name reelflow --update-env
pm2 save
pm2 startup systemd -u "$USER" --hp "$HOME" | tail -1 | grep '^sudo' | bash || true

# libera a porta no firewall, se o ufw estiver ativo
if command -v ufw >/dev/null && sudo ufw status | grep -q "Status: active"; then sudo ufw allow "$PORTA"/tcp; fi

IP=$(curl -fsS https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
echo
echo "Pronto! Abra no navegador:  http://$IP:$PORTA/painel"
echo "Usuário: qualquer nome · Senha: a que você escolheu"
echo "Ver o log:  pm2 logs reelflow     Atualizar:  git pull && npm install && pm2 restart reelflow"
