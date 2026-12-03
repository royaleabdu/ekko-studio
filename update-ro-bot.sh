#!/usr/bin/env sh
# update-ro-bot.sh — jaga ro-bot tetap terupdate: image + config + coding agents.
# Taruh di folder yang sama dengan docker-compose.yml (mis. /volume1/docker/ro-bot).
#
# Pemakaian:
#   ./update-ro-bot.sh                 # update semua (image, config bila perlu, agents)
#   ./update-ro-bot.sh --check         # cek versi saja, TIDAK mengubah apa pun
#   ./update-ro-bot.sh --fix-config    # hanya benahi config pra-v12 (backup + set v12)
#   ./update-ro-bot.sh --skip-agents   # update image+config, lewati agents npm
#
# Env yang bisa dioverride: ROBOT_SERVICE (default ro-bot),
# HERMES_BIN (default /opt/hermes/.venv/bin/hermes),
# HERMES_CONFIG_DIR (default /home/agent/.hermes).
set -eu

SERVICE="${ROBOT_SERVICE:-ro-bot}"
HERMES_BIN="${HERMES_BIN:-/opt/hermes/.venv/bin/hermes}"
CONFIG_DIR="${HERMES_CONFIG_DIR:-/home/agent/.hermes}"
CONFIG_FILE="$CONFIG_DIR/config.yaml"
DC="docker compose"

log(){ printf '%s\n' "$*"; }
incontainer(){ $DC exec -T "$SERVICE" sh -lc "$1"; }

config_version(){
  incontainer "grep -m1 '^_config_version:' '$CONFIG_FILE' 2>/dev/null | tr -dc '0-9' || true"
}

need_fix_config(){
  v="$(config_version || true)"
  [ -z "$v" ] && return 0
  [ "$v" -lt 12 ] 2>/dev/null && return 0
  return 1
}

fix_config(){
  log "== Memperbaiki config (backup + set _config_version: 12) =="
  incontainer "cp '$CONFIG_FILE' '$CONFIG_FILE.pre-v12.\$(date +%s).bak' 2>/dev/null || true"
  incontainer "if grep -q '^_config_version:' '$CONFIG_FILE'; then \
      sed -i 's/^_config_version:.*/_config_version: 12/' '$CONFIG_FILE'; \
    else \
      printf '_config_version: 12\n' | cat - '$CONFIG_FILE' > '$CONFIG_FILE.tmp' && mv '$CONFIG_FILE.tmp' '$CONFIG_FILE'; \
    fi"
  log "   _config_version sekarang: $(config_version || echo '?')"
}

update_agents(){
  log "== Memperbarui coding agents (npm) =="
  incontainer 'for p in \
      @anthropic-ai/claude-code @openai/codex opencode-ai @deepseek-ai/dsh \
      @earendil-works/pi-coding-agent @xai-official/grok @qwen-code/qwen-code \
      @moonshot-ai/kimi-code @tencent-ai/codebuddy-code @qoder-ai/qodercli \
      @github/copilot ; do \
      printf -- "-- %s " "$p"; \
      npm install -g "$p@latest" >/dev/null 2>&1 && echo ok || echo GAGAL; \
    done'
}

verify_config(){
  log "== Verifikasi config =="
  if $DC logs --since 5m "$SERVICE" 2>&1 | grep -qi "config migration skipped"; then
    log "PERINGATAN: config masih pra-v12. Jalankan regenerasi:"
    log "   $DC exec -it $SERVICE sh -lc '$HERMES_BIN setup'"
    log "   lalu isi ulang API key di Settings, kemudian: $DC restart $SERVICE"
  else
    log "Config OK (tidak ada warning migrasi)."
  fi
}

do_check(){
  log "== Cek versi (read-only) =="
  log "-- Image lokal:"; $DC images "$SERVICE" 2>/dev/null || true
  log "-- Config: _config_version=$(config_version || echo '<none>')"
  log "-- Hermes runtime:"; incontainer "$HERMES_BIN --version" 2>/dev/null || log "   (tidak bisa baca)"
  log "-- Agents terpasang:"; incontainer 'npm ls -g --depth=0 2>/dev/null || true'
}

MODE="apply"
case "${1:-}" in
  --check)       MODE="check" ;;
  --fix-config)  MODE="fix" ;;
  --skip-agents) MODE="skipagents" ;;
  "")            ;;
  *) log "Opsi tidak dikenal: $1"; exit 2 ;;
esac

[ "$MODE" = "check" ] && { do_check; exit 0; }

if [ "$MODE" = "fix" ]; then
  fix_config
  $DC restart "$SERVICE"
  verify_config
  exit 0
fi

# apply / skipagents
log "== Pull image terbaru =="
$DC pull "$SERVICE"

if need_fix_config; then
  fix_config
else
  log "Config sudah v$(config_version) — tidak perlu migrasi."
fi

[ "$MODE" != "skipagents" ] && update_agents

log "== Menyalakan ulang container =="
$DC up -d "$SERVICE"
$DC restart "$SERVICE"
verify_config
log "Selesai. Buka http://<ip-nas>:6060"