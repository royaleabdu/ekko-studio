# Update ro-bot (image + config + agents)

ro-bot punya 3 lapis yang harus dijaga sinkron:

| Lapis | Apa | Sumber update |
|-------|-----|---------------|
| Image | ro-bot + hermes-agent (runtime) | Docker Hub `royaleabdu/ro-bot:latest` |
| Config | `~/.hermes/config.yaml` (provider, key) | migrasi/regenerate di volume data |
| Agents | opencode, claude, codex, dll. (npm) | npm registry (`@latest`) |

Masalah chat "tidak ada output" biasanya karena **config pra-v12** tidak kompatibel
dengan runtime baru. Setelah config dibawa ke v12, update image berikutnya migrasi
otomatis.

## Pakai skrip

Salin `update-ro-bot.sh` ke folder compose (mis. `/volume1/docker/ro-bot`), lalu:

```bash
./update-ro-bot.sh --check        # lihat versi (image, config, agents) — tidak mengubah
./update-ro-bot.sh --fix-config   # benahi config pra-v12 (backup + set _config_version: 12)
./update-ro-bot.sh                # update semua: image + config + agents + restart
./update-ro-bot.sh --skip-agents  # update image+config saja
```

## Kalau `--fix-config` masih memperingatkan migrasi

Config 2 tahun lalu bisa beda struktur. Regenerasi (isi ulang API key via Settings):

```bash
sudo docker compose exec -it ro-bot sh -lc '/opt/hermes/.venv/bin/hermes setup'
sudo docker compose restart ro-bot
# buka Settings → Providers/Models, masukkan lagi API key, lalu chat
```

## Coding agents native (tidak dikelola Studio)

`cursor`, `antigravity`, `zcode` tidak lewat npm — update via installer resmi masing-masing.
opencode v2.x juga bukan paket npm `opencode-ai` (npm `latest` = 1.19.6); v2 didistribusikan
lewat channel lain.