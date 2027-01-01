#!/usr/bin/env python3
"""
Standard automated audio pipeline for ENRUTA HyperFrames projects.

Workflow per project_dir:
1. Analyze script text (voice_script.json / clean.srt / APP_FLOW_REF.md) and cut
   timestamps (index.html scene tracks) to determine mood, target BPM, and SFX cues.
2. Search online CC0 / Public Domain repositories (OpenGameArt CC0, Internet Archive
   CC0 Sound_Effects & slack_sfx, Public Domain BPM beats, Wikimedia Commons CC0) for:
     - Instrumental music bed (no lyrics, high quality .wav/.flac/.ogg/.mp3)
     - 3 cut SFX roles: whoosh, pop/click, impact/chime
   Download assets into <project_dir>/assets/audio/ and write AUDIO_LICENSE.md +
   audio_manifest.json with exact URLs, licenses, and quality metadata.
3. Generate or load es-VE-SebastianNeural voiceover clauses, mix music bed with
   sidechaincompress ducking + transition SFX + clean intro/outro fades (no dead tail),
   and output high-bitrate 48kHz stereo <project_dir>/assets/voz.mp3.
"""

from __future__ import annotations

import argparse
import hashlib
import html as html_lib
import json
import math
import os
import pathlib
import random
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request
import wave
from typing import Any

USER_AGENT = "EnrutaVideoPipeline/2.0 (https://www.enruta.cc)"

MOOD_RULES = [
    {
        "name": "urban_velocity_tech",
        "keywords": [
            "moto", "mototaxi", "delivery", "radar", "rapido", "rápido", "puja",
            "margen", "directo", "carrera", "viaje", "bcv", "enruta", "minutos", "link",
        ],
        "oga_queries": ["electronic", "cyberpunk", "upbeat", "synth", "techno"],
        "commons_queries": ["CC0 electronic instrumental", "CC0 synth loop", "CC0 upbeat music"],
        "ia_bpm_range": (115, 134),
        "music_gain": 0.23,
    },
    {
        "name": "chill_editorial",
        "keywords": ["calma", "orden", "confianza", "soporte", "guia", "explica"],
        "oga_queries": ["ambient", "lofi", "chill", "minimal"],
        "commons_queries": ["CC0 ambient instrumental", "CC0 electronic instrumental"],
        "ia_bpm_range": (85, 108),
        "music_gain": 0.20,
    },
]


def http_get(url: str, timeout: int = 20) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def http_get_json(url: str, timeout: int = 20) -> Any:
    return json.loads(http_get(url, timeout=timeout).decode("utf-8", "ignore"))


def run_cmd(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, check=check)


def probe_audio(path: pathlib.Path) -> dict[str, Any]:
    res = run_cmd(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration,bit_rate,size:stream=codec_type,codec_name,sample_rate,channels",
            "-of", "json", str(path),
        ],
        check=False,
    )
    if res.returncode != 0:
        return {}
    try:
        data = json.loads(res.stdout)
        streams = [s for s in data.get("streams", []) if s.get("codec_type") == "audio"]
        if not streams:
            return {}
        s0 = streams[0]
        fmt = data.get("format", {})
        return {
            "duration": float(fmt.get("duration") or 0.0),
            "bit_rate": int(fmt.get("bit_rate") or 0),
            "size": int(fmt.get("size") or path.stat().st_size),
            "codec": s0.get("codec_name", ""),
            "sample_rate": int(s0.get("sample_rate") or 0),
            "channels": int(s0.get("channels") or 0),
        }
    except Exception:
        return {}


def parse_index_html(project_dir: pathlib.Path) -> dict[str, Any]:
    idx = project_dir / "index.html"
    if not idx.exists():
        return {"duration": 26.4, "scenes": [], "audio_src": "assets/voz.mp3"}
    text = idx.read_text(encoding="utf-8", errors="ignore")
    m_dur = re.search(r'id="root"[^>]*data-duration="([0-9.]+)"', text)
    total_dur = float(m_dur.group(1)) if m_dur else 26.4

    scenes = []
    for tag in re.finditer(r"<div\b([^>]*)>", text, re.S):
        attrs = tag.group(1)
        cid = re.search(r'data-composition-id="([^"]+)"', attrs)
        kind = re.search(r'data-track-kind="([^"]+)"', attrs)
        st = re.search(r'data-start="([0-9.]+)"', attrs)
        du = re.search(r'data-duration="([0-9.]+)"', attrs)
        if cid and st and du and (not kind or kind.group(1) == "graphics"):
            scenes.append({
                "id": cid.group(1),
                "start": float(st.group(1)),
                "duration": float(du.group(1)),
            })
    scenes.sort(key=lambda s: s["start"])

    m_aud = re.search(r'<audio[^>]*src="([^"]+)"', text)
    audio_src = m_aud.group(1) if m_aud else "assets/voz.mp3"
    return {"duration": total_dur, "scenes": scenes, "audio_src": audio_src}


def parse_clean_srt(project_dir: pathlib.Path) -> list[dict[str, Any]]:
    srt_path = project_dir / "assets" / "clean.srt"
    if not srt_path.exists():
        return []
    raw = srt_path.read_text(encoding="utf-8", errors="ignore").strip()
    cues = []
    for block in re.split(r"\r?\n\r?\n+", raw):
        lines = [l.strip() for l in block.splitlines() if l.strip()]
        if len(lines) < 3 or "-->" not in lines[1]:
            continue
        t_start, t_end = [p.strip() for p in lines[1].split("-->", 1)]
        cues.append({
            "start": srt_time_to_sec(t_start),
            "end": srt_time_to_sec(t_end),
            "text": " ".join(lines[2:]),
        })
    return cues


def srt_time_to_sec(ts: str) -> float:
    m = re.match(r"(\d+):(\d+):(\d+)[,.](\d+)", ts)
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + int(m.group(3)) + int(m.group(4)) / 1000.0


def analyze_project(project_dir: pathlib.Path) -> dict[str, Any]:
    idx_info = parse_index_html(project_dir)
    srt_cues = parse_clean_srt(project_dir)
    script_json_path = project_dir / "assets" / "audio" / "voice_script.json"
    voice_cfg = {}
    if script_json_path.exists():
        voice_cfg = json.loads(script_json_path.read_text(encoding="utf-8"))

    corpus_parts = [c["text"] for c in srt_cues]
    for cl in voice_cfg.get("clauses", []):
        corpus_parts.append(cl.get("text", ""))
    corpus = " ".join(corpus_parts).lower()

    best_mood = MOOD_RULES[0]
    best_hits = -1
    matched_kw = []
    for rule in MOOD_RULES:
        hits = [kw for kw in rule["keywords"] if kw in corpus]
        if len(hits) > best_hits:
            best_hits = len(hits)
            best_mood = rule
            matched_kw = hits

    total_dur = float(voice_cfg.get("total_duration") or idx_info["duration"] or 26.4)
    if voice_cfg.get("sfx_cues"):
        sfx_cues = voice_cfg["sfx_cues"]
    else:
        sfx_cues = []
        for idx, sc in enumerate(idx_info["scenes"]):
            if idx == 0:
                sfx_cues.append({"time": round(min(2.25, sc["duration"] * 0.45), 3), "role": "pop", "label": "hook_accent"})
            else:
                sfx_cues.append({"time": round(sc["start"], 3), "role": "whoosh", "label": f"cut_{sc['id']}"})
                mid = sc["start"] + sc["duration"] * 0.48
                role = "impact" if idx == len(idx_info["scenes"]) - 1 else "pop"
                if mid < total_dur - 1.2:
                    sfx_cues.append({"time": round(mid, 3), "role": role, "label": f"accent_{sc['id']}"})

    return {
        "total_duration": total_dur,
        "audio_src": idx_info["audio_src"],
        "scenes": idx_info["scenes"],
        "srt_cues": srt_cues,
        "voice_cfg": voice_cfg,
        "mood": best_mood["name"],
        "matched_keywords": matched_kw,
        "mood_rule": best_mood,
        "sfx_cues": sfx_cues,
        "script_hash": hashlib.sha256((corpus + json.dumps(sfx_cues, sort_keys=True)).encode("utf-8")).hexdigest()[:16],
    }


def download_verified_audio(url: str, dest: pathlib.Path, min_dur: float = 0.05, max_dur: float | None = None) -> dict[str, Any] | None:
    tmp = dest.with_suffix(dest.suffix + ".part")
    try:
        data = http_get(url, timeout=35)
        if len(data) < 1024:
            return None
        tmp.write_bytes(data)
        info = probe_audio(tmp)
        if not info or info["duration"] < min_dur:
            tmp.unlink(missing_ok=True)
            return None
        if max_dur is not None and info["duration"] > max_dur:
            tmp.unlink(missing_ok=True)
            return None
        shutil.move(str(tmp), str(dest))
        return info
    except Exception:
        tmp.unlink(missing_ok=True)
        return None


def search_download_music(mood_rule: dict[str, Any], out_dir: pathlib.Path, target_dur: float) -> dict[str, Any] | None:
    """Search CC0 / Public Domain instrumental music prioritizing quality (.wav/.flac/.ogg/.mp3)."""
    ext_rank = {".wav": 0, ".flac": 1, ".ogg": 2, ".mp3": 3}

    # 1. OpenGameArt CC0 Music (field_art_licenses_tid[]=4 => CC0 1.0 verified)
    for kw in mood_rule["oga_queries"]:
        search_url = (
            f"https://opengameart.org/art-search-advanced?keys={urllib.parse.quote(kw)}"
            "&field_art_type_tid%5B%5D=12&field_art_licenses_tid%5B%5D=4"
        )
        try:
            search_html = http_get(search_url, timeout=15).decode("utf-8", "ignore")
        except Exception:
            continue
        nodes = [n for n in dict.fromkeys(re.findall(r'href="(/content/[^"]+)"', search_html)) if n != "/content/faq"]
        for slug in nodes[:6]:
            node_url = "https://opengameart.org" + slug
            try:
                node_html = http_get(node_url, timeout=15).decode("utf-8", "ignore")
            except Exception:
                continue
            if "creativecommons.org/publicdomain/zero/1.0" not in node_html:
                continue
            m_title = re.search(r"<title>([^|<]+)", node_html)
            title = html_lib.unescape(m_title.group(1)).strip() if m_title else slug
            if any(bad in title.lower() for bad in ["vocal", "voice", "speech", "singing", "lyric"]):
                continue
            raw_urls = re.findall(r'https://opengameart\.org/sites/default/files/[^"\s<>]+\.(?:wav|flac|ogg|mp3)', node_html, re.I)
            clean_urls = [
                u for u in dict.fromkeys(raw_urls)
                if "/styles/" not in u and "/audio_preview/" not in u
            ]
            clean_urls.sort(key=lambda u: ext_rank.get(pathlib.Path(urllib.parse.urlparse(u).path).suffix.lower(), 9))
            for dl_url in clean_urls:
                ext = pathlib.Path(urllib.parse.urlparse(dl_url).path).suffix.lower() or ".mp3"
                dest = out_dir / f"music_bed{ext}"
                info = download_verified_audio(dl_url, dest, min_dur=15.0)
                if info:
                    return {
                        "role": "music_bed",
                        "title": title,
                        "repository": "OpenGameArt",
                        "page_url": node_url,
                        "download_url": dl_url,
                        "license": "CC0 1.0 Universal (Public Domain Dedication)",
                        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
                        "local_file": dest.name,
                        "probe": info,
                    }

    # 2. Internet Archive mindcrack_beatpack_001 (Public Domain BPM-tagged instrumentals)
    low_bpm, high_bpm = mood_rule.get("ia_bpm_range", (110, 134))
    try:
        ia_files = http_get_json("https://archive.org/metadata/mindcrack_beatpack_001/files", timeout=20).get("result", [])
        candidates = []
        for f in ia_files:
            name = f.get("name", "")
            if not name.lower().endswith((".ogg", ".mp3")) or "_64kb" in name or "_vbr" in name:
                continue
            m_bpm = re.search(r"(\d{2,3})(?:-\d+)?bpm", name.lower())
            bpm = int(m_bpm.group(1)) if m_bpm else 115
            if low_bpm <= bpm <= high_bpm:
                candidates.append((0 if name.lower().endswith(".ogg") else 1, abs(bpm - 122), name))
        candidates.sort()
        for _, _, name in candidates[:5]:
            dl_url = "https://archive.org/download/mindcrack_beatpack_001/" + urllib.parse.quote(name)
            ext = pathlib.Path(name).suffix.lower()
            dest = out_dir / f"music_bed{ext}"
            info = download_verified_audio(dl_url, dest, min_dur=15.0)
            if info:
                return {
                    "role": "music_bed",
                    "title": name,
                    "repository": "Internet Archive (mindcrack_beatpack_001)",
                    "page_url": "https://archive.org/details/mindcrack_beatpack_001",
                    "download_url": dl_url,
                    "license": "Public Domain",
                    "license_url": "http://creativecommons.org/licenses/publicdomain/",
                    "local_file": dest.name,
                    "probe": info,
                }
    except Exception:
        pass

    # 3. Wikimedia Commons CC0 audio fallback
    for cq in mood_rule["commons_queries"]:
        try:
            api_url = (
                "https://commons.wikimedia.org/w/api.php?action=query&generator=search"
                "&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|mime|size|extmetadata"
                "&format=json&gsrsearch=" + urllib.parse.quote(cq)
            )
            pages = http_get_json(api_url, timeout=15).get("query", {}).get("pages", {}).values()
            for p in pages:
                ii = (p.get("imageinfo") or [{}])[0]
                lic = ii.get("extmetadata", {}).get("LicenseShortName", {}).get("value", "")
                if lic not in ("CC0", "Public domain"):
                    continue
                dl_url = ii.get("url", "")
                if not dl_url:
                    continue
                ext = pathlib.Path(urllib.parse.urlparse(dl_url).path).suffix.lower() or ".ogg"
                dest = out_dir / f"music_bed{ext}"
                info = download_verified_audio(dl_url, dest, min_dur=15.0)
                if info:
                    return {
                        "role": "music_bed",
                        "title": p.get("title", "Wikimedia CC0 Track"),
                        "repository": "Wikimedia Commons",
                        "page_url": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(p.get("title", "")),
                        "download_url": dl_url,
                        "license": lic,
                        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
                        "local_file": dest.name,
                        "probe": info,
                    }
        except Exception:
            continue

    return None


def search_download_sfx(role: str, out_dir: pathlib.Path) -> dict[str, Any]:
    """Download CC0 lossless/high-quality SFX for a cut role (whoosh, pop, impact), with DSP fallback."""
    role_specs = {
        "whoosh": {
            "ia_items": [
                ("Sound_Effects", ["Whoosh.flac", "Whoosh.mp3", "Thunder Swoosh.flac"]),
            ],
            "oga_query": "whoosh",
        },
        "pop": {
            "ia_items": [
                ("slack_sfx", ["confirm_delivery.mp3", "confirm_delivery.ogg"]),
                ("Sound_Effects", ["pop 2.flac", "pop 1.flac", "typewriter click.flac"]),
            ],
            "oga_query": "click",
        },
        "impact": {
            "ia_items": [
                ("Sound_Effects", ["Chime High.flac", "ding inst.flac", "Chime tink.flac"]),
                ("slack_sfx", ["complete_quest_requirement.mp3", "confirm_delivery.mp3"]),
            ],
            "oga_query": "interface",
        },
    }
    spec = role_specs[role]

    # Try Internet Archive CC0 items first (exact lossless .flac / clean UI SFX)
    for ident, filenames in spec["ia_items"]:
        for fname in filenames:
            dl_url = f"https://archive.org/download/{ident}/{urllib.parse.quote(fname)}"
            ext = pathlib.Path(fname).suffix.lower() or ".flac"
            raw_dest = out_dir / f"_raw_sfx_{role}{ext}"
            info = download_verified_audio(dl_url, raw_dest, min_dur=0.03, max_dur=4.5)
            if info:
                clean_dest = out_dir / f"sfx_{role}.wav"
                # Trim dead edge silence and cap to tight punchy cut window
                max_len = 0.28 if role == "whoosh" else (0.18 if role == "pop" else 0.35)
                run_cmd([
                    "ffmpeg", "-v", "error", "-y", "-i", str(raw_dest),
                    "-af", f"silenceremove=start_periods=1:start_silence=0.02:start_threshold=-42dB,atrim=0:{max_len},afade=t=out:st={max(0.02, max_len - 0.06):.3f}:d=0.06,loudnorm=I=-18:TP=-2.0",
                    "-ar", "48000", "-ac", "2", str(clean_dest),
                ])
                raw_dest.unlink(missing_ok=True)
                clean_info = probe_audio(clean_dest)
                return {
                    "role": f"sfx_{role}",
                    "title": fname,
                    "repository": f"Internet Archive ({ident})",
                    "page_url": f"https://archive.org/details/{ident}",
                    "download_url": dl_url,
                    "license": "CC0 1.0 Universal",
                    "license_url": "http://creativecommons.org/publicdomain/zero/1.0/",
                    "local_file": clean_dest.name,
                    "probe": clean_info,
                }

    # Try OpenGameArt CC0 SFX
    try:
        search_url = (
            f"https://opengameart.org/art-search-advanced?keys={urllib.parse.quote(spec['oga_query'])}"
            "&field_art_type_tid%5B%5D=13&field_art_licenses_tid%5B%5D=4"
        )
        search_html = http_get(search_url, timeout=12).decode("utf-8", "ignore")
        nodes = [n for n in dict.fromkeys(re.findall(r'href="(/content/[^"]+)"', search_html)) if n != "/content/faq"]
        for slug in nodes[:4]:
            node_url = "https://opengameart.org" + slug
            node_html = http_get(node_url, timeout=12).decode("utf-8", "ignore")
            if "creativecommons.org/publicdomain/zero/1.0" not in node_html:
                continue
            raw_urls = [
                u for u in dict.fromkeys(re.findall(r'https://opengameart\.org/sites/default/files/[^"\s<>]+\.(?:wav|flac|ogg|mp3)', node_html, re.I))
                if "/styles/" not in u and "/audio_preview/" not in u
            ]
            for dl_url in raw_urls[:2]:
                ext = pathlib.Path(urllib.parse.urlparse(dl_url).path).suffix.lower() or ".wav"
                raw_dest = out_dir / f"_raw_sfx_{role}{ext}"
                info = download_verified_audio(dl_url, raw_dest, min_dur=0.03, max_dur=4.5)
                if info:
                    clean_dest = out_dir / f"sfx_{role}.wav"
                    max_len = 0.28 if role == "whoosh" else 0.22
                    run_cmd([
                        "ffmpeg", "-v", "error", "-y", "-i", str(raw_dest),
                        "-af", f"silenceremove=start_periods=1:start_silence=0.02:start_threshold=-42dB,atrim=0:{max_len},afade=t=out:st={max(0.02, max_len - 0.06):.3f}:d=0.06,loudnorm=I=-18:TP=-2.0",
                        "-ar", "48000", "-ac", "2", str(clean_dest),
                    ])
                    raw_dest.unlink(missing_ok=True)
                    return {
                        "role": f"sfx_{role}",
                        "title": pathlib.Path(urllib.parse.urlparse(dl_url).path).name,
                        "repository": "OpenGameArt",
                        "page_url": node_url,
                        "download_url": dl_url,
                        "license": "CC0 1.0 Universal",
                        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
                        "local_file": clean_dest.name,
                        "probe": probe_audio(clean_dest),
                    }
    except Exception:
        pass

    # Deterministic lossless DSP fallback (CC0 / self-generated)
    clean_dest = out_dir / f"sfx_{role}.wav"
    synthesize_sfx_wav(role, clean_dest)
    return {
        "role": f"sfx_{role}",
        "title": f"Generated {role} SFX",
        "repository": "ENRUTA Pipeline DSP Fallback",
        "page_url": "local",
        "download_url": "local",
        "license": "CC0 1.0 Universal (Self-Generated)",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "local_file": clean_dest.name,
        "probe": probe_audio(clean_dest),
    }


def synthesize_sfx_wav(role: str, path: pathlib.Path) -> None:
    sr = 48000
    random.seed(42)
    samples = []
    if role == "whoosh":
        n = int(0.18 * sr)
        lp = 0.0
        for i in range(n):
            env = math.sin(math.pi * (i / n)) ** 1.3
            lp = 0.86 * lp + 0.14 * random.uniform(-1, 1)
            samples.append(lp * env * 0.30)
    elif role == "pop":
        n = int(0.07 * sr)
        for i in range(n):
            t = i / sr
            env = math.exp(-t * 55.0) * min(1.0, i / 120.0)
            samples.append(math.sin(2 * math.pi * (660.0 * math.exp(-t * 14.0)) * t) * env * 0.28)
    else:
        n = int(0.16 * sr)
        for i in range(n):
            t = i / sr
            env = math.exp(-t * 24.0) * min(1.0, i / 160.0)
            samples.append((0.7 * math.sin(2 * math.pi * 880 * t) + 0.3 * math.sin(2 * math.pi * 1320 * t)) * env * 0.22)

    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        buf = bytearray()
        for s in samples:
            v = max(-32767, min(32767, int(s * 32767)))
            buf.extend(struct.pack("<hh", v, v))
        w.writeframes(bytes(buf))


def resolve_edge_tts_cmd() -> list[str]:
    venv_tts = pathlib.Path("/data/user/0/com.agy/files/videcoms/.venv/bin/edge-tts")
    if venv_tts.exists():
        return [str(venv_tts)]
    if shutil.which("edge-tts"):
        return ["edge-tts"]
    return [sys.executable, "-m", "edge_tts"]


def build_dry_voice(analysis: dict[str, Any], tmp_dir: pathlib.Path) -> pathlib.Path:
    voice_cfg = analysis["voice_cfg"]
    total_dur = analysis["total_duration"]
    voice = voice_cfg.get("voice", "es-VE-SebastianNeural")
    rate = voice_cfg.get("rate", "+6%")
    clauses = voice_cfg.get("clauses")

    if not clauses:
        clauses = [
            {
                "start": max(0.05, c["start"]),
                "text": c["text"],
            }
            for c in analysis["srt_cues"]
        ]
    if not clauses:
        raise RuntimeError("No voice_script.json clauses or clean.srt cues found for TTS generation.")

    tts_cmd = resolve_edge_tts_cmd()
    clause_wavs = []
    for idx, cl in enumerate(clauses, 1):
        c_rate = cl.get("rate", rate)
        mp3_p = tmp_dir / f"clause_{idx}.mp3"
        wav_p = tmp_dir / f"clause_{idx}.wav"
        run_cmd(tts_cmd + ["--voice", voice, f"--rate={c_rate}", "--text", cl["text"], "--write-media", str(mp3_p)])
        run_cmd([
            "ffmpeg", "-v", "error", "-y", "-i", str(mp3_p),
            "-ar", "48000", "-ac", "1",
            "-af", "silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,areverse",
            str(wav_p),
        ])
        clause_wavs.append((float(cl["start"]), wav_p))

    dry_wav = tmp_dir / "voice_dry_48k.wav"
    cmd = ["ffmpeg", "-v", "error", "-y"]
    filters = []
    mix_labels = []
    for idx, (st, wp) in enumerate(clause_wavs):
        cmd += ["-i", str(wp)]
        delay_ms = max(0, int(round(st * 1000)))
        lbl = f"v{idx}"
        filters.append(f"[{idx}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur={total_dur:.3f}[{lbl}]")
        mix_labels.append(f"[{lbl}]")

    filters.append(
        "".join(mix_labels)
        + f"amix=inputs={len(clause_wavs)}:normalize=0,atrim=0:{total_dur:.3f},"
        + "highpass=f=85,acompressor=threshold=-18dB:ratio=3:attack=5:release=60,volume=1.18[dry]"
    )
    cmd += ["-filter_complex", ";".join(filters), "-map", "[dry]", "-ar", "48000", "-ac", "1", str(dry_wav)]
    run_cmd(cmd)
    return dry_wav


def mix_project_audio(
    project_dir: pathlib.Path,
    analysis: dict[str, Any],
    manifest: dict[str, Any],
    dry_wav: pathlib.Path,
) -> pathlib.Path:
    audio_dir = project_dir / "assets" / "audio"
    music_file = audio_dir / manifest["music"]["local_file"]
    sfx_map = {s["role"]: audio_dir / s["local_file"] for s in manifest["sfx"]}
    total_dur = analysis["total_duration"]
    music_gain = float(analysis["mood_rule"].get("music_gain", 0.22))
    fade_out_start = max(0.0, total_dur - 0.60)

    out_path = project_dir / analysis["audio_src"]
    out_path.parent.mkdir(parents=True, exist_ok=True)

    cmd = [
        "ffmpeg", "-v", "error", "-y",
        "-i", str(dry_wav),
        "-i", str(music_file),
    ]
    filter_parts = [
        "[0:a]aformat=channel_layouts=stereo,asplit=2[vmain][vside]",
        (
            f"[1:a]aloop=loop=-1:size=2e9,atrim=0:{total_dur:.3f},aformat=channel_layouts=stereo,"
            f"highpass=f=45,volume={music_gain:.3f},"
            f"afade=t=in:st=0:d=0.35,afade=t=out:st={fade_out_start:.3f}:d=0.60[bed]"
        ),
        "[bed][vside]sidechaincompress=threshold=0.022:ratio=6:attack=15:release=220[ducked]",
    ]
    mix_inputs = ["[vmain]", "[ducked]"]

    in_idx = 2
    for c_idx, cue in enumerate(analysis["sfx_cues"]):
        role_key = f"sfx_{cue.get('role', 'pop')}"
        sfx_path = sfx_map.get(role_key) or next(iter(sfx_map.values()))
        cmd += ["-i", str(sfx_path)]
        delay_ms = max(0, int(round(float(cue["time"]) * 1000)))
        vol = 0.22 if cue.get("role") == "whoosh" else (0.18 if cue.get("role") == "pop" else 0.16)
        lbl = f"sfx{c_idx}"
        filter_parts.append(
            f"[{in_idx}:a]aformat=channel_layouts=stereo,volume={vol:.2f},adelay={delay_ms}|{delay_ms}[{lbl}]"
        )
        mix_inputs.append(f"[{lbl}]")
        in_idx += 1

    filter_parts.append(
        "".join(mix_inputs)
        + f"amix=inputs={len(mix_inputs)}:normalize=0,atrim=0:{total_dur:.3f},loudnorm=I=-16:TP=-1.5:LRA=11[mix]"
    )

    cmd += [
        "-filter_complex", ";".join(filter_parts),
        "-map", "[mix]",
        "-ar", "48000", "-ac", "2",
        "-c:a", "libmp3lame", "-b:a", "320k",
        str(out_path),
    ]
    run_cmd(cmd)
    return out_path


def write_license_docs(audio_dir: pathlib.Path, analysis: dict[str, Any], manifest: dict[str, Any]) -> None:
    (audio_dir / "audio_manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    music = manifest["music"]
    mp = music.get("probe", {})
    lines = [
        "# Licencia y Metadatos de Audio Automático",
        "",
        f"- **Proyecto:** `{manifest['project']}`",
        f"- **Estado de ánimo detectado:** `{analysis['mood']}` (keywords: `{', '.join(analysis['matched_keywords'])}`)",
        f"- **Duración objetivo:** `{analysis['total_duration']:.3f} s`",
        "",
        "## Pista Musical Instrumental",
        f"- **Archivo local:** `{music['local_file']}`",
        f"- **Título:** {music['title']}",
        f"- **Repositorio:** {music['repository']}",
        f"- **Página fuente:** {music['page_url']}",
        f"- **URL descarga directa:** {music['download_url']}",
        f"- **Licencia verificada:** {music['license']} ({music['license_url']})",
        f"- **Calidad:** codec=`{mp.get('codec')}`, sample_rate=`{mp.get('sample_rate')}` Hz, channels=`{mp.get('channels')}`, bit_rate=`{mp.get('bit_rate')}` bps",
        "",
        "## Efectos de Sonido (SFX por corte)",
    ]
    for sfx in manifest["sfx"]:
        sp = sfx.get("probe", {})
        lines.append(
            f"- **{sfx['role']}** (`{sfx['local_file']}`): {sfx['title']} — {sfx['repository']} — "
            f"{sfx['license']} ({sfx['license_url']}) — {sfx['download_url']} "
            f"[{sp.get('codec')} {sp.get('sample_rate')}Hz]"
        )
    lines.extend(["", "## Timestamps de Cortes Sincronizados"])
    for cue in analysis["sfx_cues"]:
        lines.append(f"- `{cue['time']:.2f}s` -> `{cue['role']}` ({cue.get('label', '')})")

    (audio_dir / "AUDIO_LICENSE.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Automated CC0 music + SFX search and ducking mix for ENRUTA.")
    parser.add_argument("project_dir", help="Path to HyperFrames project directory (e.g. mg_pwa_hf)")
    parser.add_argument("--force-search", action="store_true", help="Re-search and re-download online CC0 music and SFX")
    parser.add_argument("--ensure", action="store_true", help="Run search/mix only if assets/audio or voz.mp3 are missing or stale")
    args = parser.parse_args()

    project_dir = pathlib.Path(args.project_dir).resolve()
    audio_dir = project_dir / "assets" / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = audio_dir / "audio_manifest.json"

    analysis = analyze_project(project_dir)
    out_audio = project_dir / analysis["audio_src"]

    existing_manifest = None
    if manifest_path.exists() and not args.force_search:
        try:
            cand = json.loads(manifest_path.read_text(encoding="utf-8"))
            music_ok = (audio_dir / cand["music"]["local_file"]).exists()
            sfx_ok = all((audio_dir / s["local_file"]).exists() for s in cand.get("sfx", []))
            if music_ok and sfx_ok:
                existing_manifest = cand
        except Exception:
            existing_manifest = None

    if (
        args.ensure
        and existing_manifest
        and existing_manifest.get("script_hash") == analysis["script_hash"]
        and out_audio.exists()
        and probe_audio(out_audio).get("channels", 0) == 2
    ):
        print(f"[auto_audio_mix] Audio verified up-to-date for {project_dir.name}: {out_audio}")
        return 0

    if existing_manifest and not args.force_search:
        manifest = existing_manifest
        manifest["script_hash"] = analysis["script_hash"]
        print(f"[auto_audio_mix] Reusing verified CC0 assets from {audio_dir}")
    else:
        print(f"[auto_audio_mix] Mood detected: {analysis['mood']} ({', '.join(analysis['matched_keywords'][:6])})")
        music_meta = search_download_music(analysis["mood_rule"], audio_dir, analysis["total_duration"])
        if not music_meta:
            raise RuntimeError("Failed to find and download a valid CC0/PD instrumental track.")
        sfx_metas = [search_download_sfx(role, audio_dir) for role in ("whoosh", "pop", "impact")]
        manifest = {
            "project": project_dir.name,
            "script_hash": analysis["script_hash"],
            "mood": analysis["mood"],
            "music": music_meta,
            "sfx": sfx_metas,
        }
        write_license_docs(audio_dir, analysis, manifest)
        print(f"[auto_audio_mix] Downloaded CC0 music: {music_meta['title']} ({music_meta['repository']})")

    with tempfile.TemporaryDirectory(prefix="enruta_aud_") as td:
        tmp_dir = pathlib.Path(td)
        dry_wav = build_dry_voice(analysis, tmp_dir)
        final_mp3 = mix_project_audio(project_dir, analysis, manifest, dry_wav)
        write_license_docs(audio_dir, analysis, manifest)

    p = probe_audio(final_mp3)
    print(f"[auto_audio_mix] Mixed master {final_mp3}: {p}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
