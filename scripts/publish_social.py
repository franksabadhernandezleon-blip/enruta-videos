#!/usr/bin/env python3
"""
GitOps social publisher for ENRUTA (zero-cost official APIs + open-source Postiz).

Supports:
1. Meta Graph API v21.0 ($0): Instagram Reels & Facebook Reels
2. TikTok Content Posting API v2 ($0): Draft inbox or audited direct publish
3. Self-hosted open-source Postiz API (Metricool alternative)

Reads declarative queue/posts.json and environment credentials injected via GitHub Secrets.
Uses Python standard library only so no extra runtime dependencies are required.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import pathlib
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

GRAPH_API_VERSION = "v21.0"
DEFAULT_QUEUE_PATH = pathlib.Path("queue/posts.json")


def utc_now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def parse_iso_utc(raw: str | None) -> dt.datetime | None:
    if not raw:
        return None
    val = raw.strip()
    if val.endswith("Z"):
        val = val[:-1] + "+00:00"
    parsed = dt.datetime.fromisoformat(val)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=dt.timezone.utc)
    return parsed.astimezone(dt.timezone.utc)


def is_post_due(post: dict[str, Any], now: dt.datetime | None = None) -> bool:
    if post.get("status") not in {"pending", "partial"}:
        return False
    publish_at = parse_iso_utc(post.get("publish_at"))
    if publish_at is None:
        return True
    return publish_at <= (now or utc_now())


def http_json(
    url: str,
    method: str = "GET",
    data: dict[str, Any] | bytes | None = None,
    headers: dict[str, str] | None = None,
    form_encoded: bool = False,
    timeout: int = 60,
) -> dict[str, Any]:
    req_headers = {"User-Agent": "EnrutaGitOpsPublisher/1.0"}
    if headers:
        req_headers.update(headers)

    body: bytes | None = None
    if isinstance(data, bytes):
        body = data
    elif isinstance(data, dict):
        if form_encoded:
            body = urllib.parse.urlencode(data).encode("utf-8")
            req_headers.setdefault("Content-Type", "application/x-www-form-urlencoded")
        else:
            body = json.dumps(data).encode("utf-8")
            req_headers.setdefault("Content-Type", "application/json")

    req = urllib.request.Request(url, data=body, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code} calling {url}: {err_body}") from exc


def publish_instagram_reel(
    video_url: str,
    caption: str,
    ig_user_id: str,
    access_token: str,
) -> dict[str, Any]:
    """Create, poll, and publish an Instagram Reel via Meta Graph API."""
    create_url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{ig_user_id}/media"
    created = http_json(
        create_url,
        method="POST",
        data={
            "media_type": "REELS",
            "video_url": video_url,
            "caption": caption,
            "share_to_feed": "true",
            "access_token": access_token,
        },
        form_encoded=True,
    )
    creation_id = created.get("id")
    if not creation_id:
        raise RuntimeError(f"Instagram container creation failed: {created}")

    status_url = (
        f"https://graph.facebook.com/{GRAPH_API_VERSION}/{creation_id}"
        f"?fields=status_code,status&access_token={urllib.parse.quote(access_token)}"
    )
    for _ in range(36):
        state = http_json(status_url, method="GET")
        code = state.get("status_code")
        if code == "FINISHED":
            break
        if code in {"ERROR", "EXPIRED"}:
            raise RuntimeError(f"Instagram video processing error: {state}")
        time.sleep(5)
    else:
        raise RuntimeError(f"Timed out waiting for Instagram container {creation_id}")

    publish_url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{ig_user_id}/media_publish"
    published = http_json(
        publish_url,
        method="POST",
        data={"creation_id": creation_id, "access_token": access_token},
        form_encoded=True,
    )
    return {"container_id": creation_id, "media_id": published.get("id")}


def publish_facebook_reel(
    video_url: str,
    caption: str,
    page_id: str,
    page_access_token: str,
) -> dict[str, Any]:
    """Publish a Facebook Page Reel using Graph API 3-phase pull from public URL."""
    base_url = f"https://graph.facebook.com/{GRAPH_API_VERSION}/{page_id}/video_reels"
    started = http_json(
        base_url,
        method="POST",
        data={"upload_phase": "start", "access_token": page_access_token},
        form_encoded=True,
    )
    video_id = started.get("video_id")
    upload_url = started.get("upload_url") or f"https://rupload.facebook.com/video-upload/{GRAPH_API_VERSION}/{video_id}"
    if not video_id:
        raise RuntimeError(f"Facebook reel start failed: {started}")

    http_json(
        upload_url,
        method="POST",
        data=b"",
        headers={
            "Authorization": f"OAuth {page_access_token}",
            "file_url": video_url,
        },
        timeout=120,
    )

    finished = http_json(
        base_url,
        method="POST",
        data={
            "upload_phase": "finish",
            "video_id": video_id,
            "video_state": "PUBLISHED",
            "description": caption,
            "access_token": page_access_token,
        },
        form_encoded=True,
    )
    return {"video_id": video_id, "success": finished.get("success", True)}


def publish_tiktok_video(
    video_url: str,
    caption: str,
    access_token: str,
    mode: str = "draft",
) -> dict[str, Any]:
    """Upload MP4 to TikTok Content Posting API v2 (draft inbox or audited direct publish)."""
    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=True) as tmp:
        req = urllib.request.Request(video_url, headers={"User-Agent": "EnrutaGitOpsPublisher/1.0"})
        with urllib.request.urlopen(req, timeout=120) as resp:
            video_bytes = resp.read()
        tmp.write(video_bytes)
        tmp.flush()

        size = len(video_bytes)
        endpoint = (
            "https://open.tiktokapis.com/v2/post/publish/video/init/"
            if mode == "direct"
            else "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/"
        )
        payload: dict[str, Any] = {
            "source_info": {
                "source": "FILE_UPLOAD",
                "video_size": size,
                "chunk_size": size,
                "total_chunk_count": 1,
            }
        }
        if mode == "direct":
            payload["post_info"] = {
                "title": caption[:2200],
                "privacy_level": os.getenv("TIKTOK_PRIVACY", "PUBLIC_TO_EVERYONE"),
                "disable_duet": False,
                "disable_comment": False,
                "disable_stitch": False,
            }

        init_res = http_json(
            endpoint,
            method="POST",
            data=payload,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json; charset=UTF-8",
            },
        )
        data = init_res.get("data", {})
        upload_url = data.get("upload_url")
        publish_id = data.get("publish_id")
        if not upload_url:
            raise RuntimeError(f"TikTok init failed: {init_res}")

        put_req = urllib.request.Request(
            upload_url,
            data=video_bytes,
            headers={
                "Content-Type": "video/mp4",
                "Content-Length": str(size),
                "Content-Range": f"bytes 0-{size - 1}/{size}",
            },
            method="PUT",
        )
        with urllib.request.urlopen(put_req, timeout=180) as put_resp:
            if put_resp.status not in (200, 201, 204):
                raise RuntimeError(f"TikTok upload returned HTTP {put_resp.status}")

        return {"publish_id": publish_id, "mode": mode, "bytes": size}


def refresh_tiktok_access_token(
    client_key: str,
    client_secret: str,
    refresh_token: str,
) -> tuple[str, str | None]:
    """Exchange a TikTok v2 refresh_token for a fresh access_token (and optional rotated refresh_token)."""
    res = http_json(
        "https://open.tiktokapis.com/v2/oauth/token/",
        method="POST",
        data={
            "client_key": client_key,
            "client_secret": client_secret,
            "grant_type": "refresh_token",
            "refresh_token": refresh_token,
        },
        form_encoded=True,
    )
    new_access = res.get("access_token")
    if not new_access:
        raise RuntimeError(f"TikTok refresh_token failed: {res}")
    return new_access, res.get("refresh_token")


def publish_via_postiz(
    video_url: str,
    post: dict[str, Any],
    pending_platforms: list[str],
    postiz_url: str,
    api_key: str,
    integration_ids: dict[str, str],
) -> dict[str, dict[str, Any]]:
    """Upload video URL and schedule/publish via self-hosted open-source Postiz API."""
    base = postiz_url.rstrip("/")
    headers = {"Authorization": api_key, "Content-Type": "application/json"}
    uploaded = http_json(
        f"{base}/api/public/v1/upload-from-url",
        method="POST",
        data={"url": video_url},
        headers=headers,
        timeout=120,
    )
    media_id = uploaded.get("id")
    media_path = uploaded.get("path")
    if not media_id or not media_path:
        raise RuntimeError(f"Postiz upload-from-url failed: {uploaded}")

    when = post.get("publish_at") or utc_now().isoformat()
    post_type = "schedule" if post.get("publish_at") else "now"

    results: dict[str, dict[str, Any]] = {}
    for plat in pending_platforms:
        integ_id = integration_ids.get(plat)
        if not integ_id:
            continue
        caption = post.get("captions", {}).get(plat, "")
        body = {
            "type": post_type,
            "date": when,
            "shortLink": False,
            "tags": [],
            "posts": [
                {
                    "integration": {"id": integ_id},
                    "value": [
                        {
                            "content": caption,
                            "image": [{"id": media_id, "path": media_path}],
                        }
                    ],
                }
            ],
        }
        created = http_json(f"{base}/api/public/v1/posts", method="POST", data=body, headers=headers)
        results[plat] = {"status": "published", "via": "postiz", "response": created}
    return results


def has_any_publisher_credentials() -> dict[str, bool]:
    postiz_ok = bool(os.getenv("POSTIZ_URL") and os.getenv("POSTIZ_API_KEY") and os.getenv("POSTIZ_INTEGRATION_IDS"))
    meta_token = os.getenv("META_ACCESS_TOKEN", "").strip()
    fb_token = os.getenv("FB_PAGE_ACCESS_TOKEN", "").strip() or meta_token
    ig_ok = bool(meta_token and os.getenv("IG_USER_ID"))
    fb_ok = bool(fb_token and os.getenv("FB_PAGE_ID"))
    tt_ok = bool(
        os.getenv("TIKTOK_ACCESS_TOKEN")
        or (os.getenv("TIKTOK_CLIENT_KEY") and os.getenv("TIKTOK_CLIENT_SECRET") and os.getenv("TIKTOK_REFRESH_TOKEN"))
    )
    return {"postiz": postiz_ok, "instagram": ig_ok, "facebook": fb_ok, "tiktok": tt_ok}


def process_post(
    post: dict[str, Any],
    url_overrides: dict[str, str],
    dry_run: bool,
    strict: bool,
) -> bool:
    """Process one due queue entry across requested platforms. Returns True if queue mutated."""
    mutated = False
    post_id = post["id"]
    video_url = url_overrides.get(post_id) or post.get("video_url", "").strip()
    if url_overrides.get(post_id) and post.get("video_url") != video_url:
        post["video_url"] = video_url
        mutated = True

    results = post.setdefault("published_results", {})
    platforms: list[str] = post.get("platforms", [])
    pending_platforms = [p for p in platforms if results.get(p, {}).get("status") != "published"]

    if not pending_platforms:
        if post.get("status") != "published":
            post["status"] = "published"
            mutated = True
        return mutated

    if not video_url:
        msg = f"[{post_id}] Missing public video_url; skipping upload."
        print(msg)
        if strict:
            raise RuntimeError(msg)
        return mutated

    creds = has_any_publisher_credentials()
    postiz_ids: dict[str, str] = {}
    if creds["postiz"]:
        postiz_ids = json.loads(os.getenv("POSTIZ_INTEGRATION_IDS", "{}"))

    if dry_run:
        for plat in pending_platforms:
            via = "postiz" if (creds["postiz"] and plat in postiz_ids) else ("official_api" if creds.get(plat) else "missing_secrets")
            print(f"[DRY-RUN] {post_id} -> {plat} ({via}) | video_url={video_url}")
        return False

    # 1) Optional self-hosted Postiz route if configured for those platforms
    postiz_targets = [p for p in pending_platforms if creds["postiz"] and p in postiz_ids]
    if postiz_targets:
        try:
            p_res = publish_via_postiz(
                video_url=video_url,
                post=post,
                pending_platforms=postiz_targets,
                postiz_url=os.environ["POSTIZ_URL"],
                api_key=os.environ["POSTIZ_API_KEY"],
                integration_ids=postiz_ids,
            )
            results.update(p_res)
            mutated = True
        except Exception as exc:
            for p in postiz_targets:
                results[p] = {"status": "error", "via": "postiz", "error": str(exc)}
            mutated = True
            if strict:
                raise

    # 2) Direct $0 official APIs for remaining platforms
    remaining = [p for p in pending_platforms if results.get(p, {}).get("status") != "published"]
    for plat in remaining:
        caption = post.get("captions", {}).get(plat, "")
        try:
            if plat == "instagram":
                if not creds["instagram"]:
                    print(f"[{post_id}] instagram skipped: META_ACCESS_TOKEN or IG_USER_ID missing.")
                    continue
                res = publish_instagram_reel(video_url, caption, os.environ["IG_USER_ID"], os.environ["META_ACCESS_TOKEN"])
                results[plat] = {"status": "published", "via": "meta_graph", "at": utc_now().isoformat(), **res}
                mutated = True
            elif plat == "facebook":
                if not creds["facebook"]:
                    print(f"[{post_id}] facebook skipped: META_ACCESS_TOKEN/FB_PAGE_ACCESS_TOKEN or FB_PAGE_ID missing.")
                    continue
                fb_tok = os.getenv("FB_PAGE_ACCESS_TOKEN") or os.environ["META_ACCESS_TOKEN"]
                res = publish_facebook_reel(video_url, caption, os.environ["FB_PAGE_ID"], fb_tok)
                results[plat] = {"status": "published", "via": "meta_graph", "at": utc_now().isoformat(), **res}
                mutated = True
            elif plat == "tiktok":
                if not creds["tiktok"]:
                    print(f"[{post_id}] tiktok skipped: TikTok credentials missing.")
                    continue
                tt_mode = os.getenv("TIKTOK_MODE", "draft").strip().lower()
                tt_tok = os.getenv("TIKTOK_ACCESS_TOKEN", "").strip()
                c_key = os.getenv("TIKTOK_CLIENT_KEY", "").strip()
                c_sec = os.getenv("TIKTOK_CLIENT_SECRET", "").strip()
                r_tok = os.getenv("TIKTOK_REFRESH_TOKEN", "").strip()
                if not tt_tok and c_key and c_sec and r_tok:
                    tt_tok, _ = refresh_tiktok_access_token(c_key, c_sec, r_tok)
                try:
                    res = publish_tiktok_video(video_url, caption, tt_tok, mode=tt_mode)
                except Exception as first_err:
                    if c_key and c_sec and r_tok and ("401" in str(first_err) or "access_token" in str(first_err).lower()):
                        tt_tok, _ = refresh_tiktok_access_token(c_key, c_sec, r_tok)
                        res = publish_tiktok_video(video_url, caption, tt_tok, mode=tt_mode)
                    else:
                        raise
                results[plat] = {"status": "published", "via": "tiktok_api", "at": utc_now().isoformat(), **res}
                mutated = True
        except Exception as exc:
            print(f"[{post_id}] {plat} error: {exc}", file=sys.stderr)
            results[plat] = {"status": "error", "error": str(exc), "at": utc_now().isoformat()}
            mutated = True
            if strict:
                raise

    done_count = sum(1 for p in platforms if results.get(p, {}).get("status") == "published")
    if done_count == len(platforms):
        post["status"] = "published"
    elif done_count > 0:
        post["status"] = "partial"
    return mutated


def main() -> int:
    parser = argparse.ArgumentParser(description="GitOps social publisher for ENRUTA queue/posts.json")
    parser.add_argument("--queue", type=pathlib.Path, default=DEFAULT_QUEUE_PATH)
    parser.add_argument("--check-due", action="store_true", help="Print JSON list of due posts and exit.")
    parser.add_argument("--video-url-map", default="", help="JSON object mapping post id -> public MP4 URL.")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--strict", action="store_true")
    parser.add_argument("--update-queue", action="store_true", help="Persist status updates back into queue JSON.")
    args = parser.parse_args()

    queue_data = json.loads(args.queue.read_text(encoding="utf-8"))
    posts: list[dict[str, Any]] = queue_data.get("posts", [])
    now = utc_now()
    due_posts = [p for p in posts if is_post_due(p, now)]

    if args.check_due:
        creds = has_any_publisher_credentials()
        summary = {
            "due_count": len(due_posts),
            "any_credentials": any(creds.values()),
            "credentials": creds,
            "due_posts": [
                {
                    "id": p["id"],
                    "project_dir": p.get("project_dir", ""),
                    "output_name": p.get("output_name", ""),
                    "video_url": p.get("video_url", ""),
                    "platforms": p.get("platforms", []),
                }
                for p in due_posts
            ],
        }
        print(json.dumps(summary))
        return 0

    url_overrides = json.loads(args.video_url_map) if args.video_url_map.strip() else {}
    any_mutated = False
    for post in due_posts:
        if process_post(post, url_overrides=url_overrides, dry_run=args.dry_run, strict=args.strict):
            any_mutated = True

    if args.update_queue and any_mutated and not args.dry_run:
        args.queue.write_text(json.dumps(queue_data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Updated {args.queue}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
