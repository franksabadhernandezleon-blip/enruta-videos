# videcoms

Herramientas instaladas en `/data/user/0/com.agy/files/videcoms` (y enlazadas en `$PREFIX/bin`):

- **Directorio de exportación por defecto:** `/storage/emulated/0/Download/` (configurado en `.env` como `VIDECOMS_EXPORT_DIR` y enlazado en `exports/`).

## Componentes instalados

1. **HyperFrames (`0.10.78`)**
   - Paquete npm local en `node_modules/hyperframes` ([package.json](./package.json)).
   - Wrapper ejecutable: `bin/hyperframes` (también en `$PREFIX/bin/hyperframes`).
   - Nota sobre renderizado (`Chrome`): en Android (`aarch64`), `hyperframes doctor` reporta que no puede gestionar la descarga automática de Chrome en `~/.cache` porque `/data/user/0/com.agy/files` y `/data/user/0` tienen permisos de escritura de grupo/propietario `system`. Si cuentas con un binario headless de Chromium compatible con Android, configúralo con `HYPERFRAMES_BROWSER_PATH=/ruta/a/chromium` y `HYPERFRAMES_CHROME_SANDBOX=0`.

2. **FFmpeg & FFprobe (`n8.1.3`)**
   - Binarios NDK nativos para Android `aarch64` (con `libx264`, `libx265`, `libmp3lame`, `libdav1d`, `libaom`, `mediacodec`) en `ffmpeg/bin/`.
   - Wrappers ejecutables: `bin/ffmpeg` y `bin/ffprobe` (limpian `LD_LIBRARY_PATH` de Termux para evitar conflicto con `/system/lib64/libunwindstack.so`).

3. **Whisper (`whisper.cpp v1.9.5`)**
   - Compilado nativamente para Android `aarch64` (`-march=armv8-a`, NEON + ARM_FMA) con `clang` mediante `whisper.cpp/Makefile.android`.
   - Binario: `whisper.cpp/build/bin/whisper-cli` (enlazado en `bin/whisper-cli` y `$PREFIX/bin/whisper-cli`).
   - Modelo multilingüe incluido: `whisper.cpp/models/ggml-base.bin`.
   - Uso de ejemplo:
     ```bash
     whisper-cli -m /data/user/0/com.agy/files/videcoms/whisper.cpp/models/ggml-base.bin -l es -f audio.wav
     ```

4. **Edge TTS (`edge-tts 7.4.3`)**
   - Instalado en el entorno virtual Python `.venv/`.
   - Binario: `.venv/bin/edge-tts` (enlazado en `bin/edge-tts` y `$PREFIX/bin/edge-tts`).
   - Uso de ejemplo:
     ```bash
     edge-tts -v es-ES-AlvaroNeural -t "Hola mundo" --write-media salida.mp3
     ```

5. **Pipelines de video con subtítulos (`render_sub_video.sh`, `enruta_reel.sh` y `srt2raw`)**
   - Renderizador de subtítulos SRT con FreeType: `tools/srt2raw.c` compilado en `bin/srt2raw` (soporta `--bg`, `--overlay` RGBA, `--bold`, `--text-color`, `--outline-color`, `--outline`, `--margin-v`, `--size`).
   - Script básico: [render_sub_video.sh](./render_sub_video.sh)
     ```bash
     bash /data/user/0/com.agy/files/videcoms/render_sub_video.sh "es-VE-SebastianNeural" "Tu texto aquí"
     ```
   - Script Reel Enruta 9:16: [enruta_reel.sh](./enruta_reel.sh)
     ```bash
     bash /data/user/0/com.agy/files/videcoms/enruta_reel.sh "es-VE-SebastianNeural" "/ruta/al/clip.mp4" "Tu guion aquí"
     ```
   - Exportan el MP4 final en `VIDECOMS_EXPORT_DIR` (`/storage/emulated/0/Download/`).

6. **Pipeline automático de música CC0, SFX por corte y mezcla (`scripts/auto_audio_mix.py`)**
   - Script estándar: [scripts/auto_audio_mix.py](./scripts/auto_audio_mix.py)
   - Analiza el guion (`assets/audio/voice_script.json`, `assets/clean.srt`) y los timestamps reales de corte en `index.html` para detectar el tono/estado de ánimo del video.
   - Busca y descarga pistas instrumentales CC0 / dominio público (OpenGameArt CC0, Internet Archive CC0/PD, Wikimedia Commons CC0) sin letra y de máxima calidad en `<project_dir>/assets/audio/` junto con 3 roles de SFX (`whoosh`, `pop`, `impact`) y registro completo de fuentes/licencias en `assets/audio/AUDIO_LICENSE.md` y `assets/audio/audio_manifest.json`.
   - Mezcla la locución (`edge-tts es-VE-SebastianNeural`) con *sidechain ducking* sobre la cama musical, fade in/out limpios y SFX sincronizados a los cortes generando `assets/voz.mp3` (48 kHz estéreo 320 kbps) antes de cada render en [render.yml](./.github/workflows/render.yml).
   - Uso manual:
     ```bash
     python3 scripts/auto_audio_mix.py mg_pwa_hf --force-search
     ```
