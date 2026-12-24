"""
KDesigner <-> Antigravity Agent Worker
--------------------------------------
Connects an external Antigravity / Gemini agent to a running KDesigner server.
Polls pending design jobs, produces a structured Scene Graph JSON (using
Google Antigravity SDK / Gemini API when available, or deterministic design synthesis),
and delivers the finished Card/Art back into the KDesigner app in real time.

Usage:
  set KDESIGNER_URL=http://127.0.0.1:3000
  set KDESIGNER_BRIDGE_TOKEN=kd_agy_...
  set GEMINI_API_KEY=... (optional)
  python integrations/antigravity-worker/worker.py
"""

import json
import os
import time
import urllib.error
import urllib.request

KDESIGNER_URL = os.environ.get("KDESIGNER_URL", "http://127.0.0.1:3000").rstrip("/")
BRIDGE_TOKEN = os.environ.get("KDESIGNER_BRIDGE_TOKEN", "")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
WORKER_ID = os.environ.get("ANTIGRAVITY_WORKER_ID", "antigravity-sdk-worker")
POLL_INTERVAL = float(os.environ.get("POLL_INTERVAL_SECONDS", "2.0"))


def api_request(method: str, path: str, payload: dict | None = None) -> dict:
    url = f"{KDESIGNER_URL}{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {
        "X-Antigravity-Token": BRIDGE_TOKEN,
        "Content-Type": "application/json",
    }
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def generate_scene_with_antigravity(job: dict) -> dict:
    """
    Produces a Scene Graph for the requested job.
    If google-antigravity or GEMINI_API_KEY is available, delegates to Gemini;
    otherwise produces a clean Antigravity-authored Scene Graph.
    """
    prompt = job["prompt"]
    width = int(job.get("width", 1080))
    height = int(job.get("height", 1080))
    style = job.get("style", "sport_epic")

    if GEMINI_API_KEY:
        system = (
            "Return ONLY valid JSON for KDesigner Scene Graph v1 with fields: "
            "schemaVersion(1), width, height, theme{category,style,palette{primary,secondary,"
            "backgroundStart,backgroundEnd,textPrimary,textMuted}}, background{type,colors,angle,"
            "pattern,glowColor,glowOpacity}, layers[]."
        )
        req_body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {
                            "text": f"Create a {width}x{height} KDesigner Scene Graph (style={style}) for: {prompt}"
                        }
                    ],
                }
            ],
            "generationConfig": {"temperature": 0.7, "responseMimeType": "application/json"},
        }
        gemini_url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            "gemini-2.5-flash:generateContent"
        )
        req = urllib.request.Request(
            gemini_url,
            data=json.dumps(req_body).encode("utf-8"),
            headers={"Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(raw_text)

    is_football = any(
        kw in prompt.lower()
        for kw in ("futebol", "jogo", "campeonato", "gol", "matchday", "flamengo", "palmeiras")
    )
    cx, cy = width // 2, height // 2
    primary = "#22c55e" if is_football else "#06b6d4"
    secondary = "#facc15" if is_football else "#38bdf8"
    bg_start = "#04140b" if is_football else "#030712"
    bg_end = "#0b3820" if is_football else "#0f172a"

    return {
        "schemaVersion": 1,
        "width": width,
        "height": height,
        "theme": {
            "category": "football" if is_football else "tech",
            "style": style,
            "palette": {
                "primary": primary,
                "secondary": secondary,
                "backgroundStart": bg_start,
                "backgroundEnd": bg_end,
                "textPrimary": "#ffffff",
                "textMuted": "#cbd5e1",
            },
        },
        "background": {
            "type": "gradient_mesh",
            "colors": [bg_start, bg_end],
            "angle": 140,
            "pattern": "pitch_lines" if is_football else "grid",
            "glowColor": primary,
            "glowOpacity": 0.36,
        },
        "layers": [
            {
                "id": "agy-frame",
                "type": "shape",
                "name": "Moldura Antigravity",
                "shape": "rect",
                "x": cx,
                "y": cy,
                "width": int(width * 0.88),
                "height": int(height * 0.88),
                "fill": "rgba(255,255,255,0.05)",
                "stroke": "rgba(255,255,255,0.18)",
                "strokeWidth": 2,
                "borderRadius": 32,
                "opacity": 1,
                "visible": True,
            },
            {
                "id": "agy-vector",
                "type": "vector",
                "name": "Símbolo Principal",
                "vectorKey": "football_crest" if is_football else "sparkles",
                "x": cx,
                "y": int(height * 0.32),
                "width": 240,
                "height": 240,
                "color": secondary,
                "accentColor": primary,
                "opacity": 1,
                "visible": True,
            },
            {
                "id": "agy-badge",
                "type": "badge",
                "name": "Selo Antigravity",
                "text": "PRODUZIDO PELO ANTIGRAVITY",
                "x": cx,
                "y": int(height * 0.14),
                "width": 410,
                "height": 52,
                "fill": secondary,
                "textColor": "#05100a",
                "borderColor": "rgba(255,255,255,0.3)",
                "fontSize": 20,
                "borderRadius": 999,
                "visible": True,
            },
            {
                "id": "agy-title",
                "type": "text",
                "name": "Título",
                "text": prompt[:42].upper(),
                "x": cx,
                "y": int(height * 0.58),
                "width": int(width * 0.78),
                "height": 200,
                "fontSize": 72,
                "fontWeight": 900,
                "color": "#ffffff",
                "align": "center",
                "shadow": True,
                "visible": True,
            },
            {
                "id": "agy-cta",
                "type": "cta",
                "name": "Ação",
                "text": "PRONTO NO APP",
                "x": cx,
                "y": int(height * 0.84),
                "width": 360,
                "height": 72,
                "fill": primary,
                "textColor": "#04120a",
                "borderColor": "rgba(255,255,255,0.3)",
                "fontSize": 24,
                "borderRadius": 18,
                "visible": True,
            },
        ],
    }


def main() -> None:
    if not BRIDGE_TOKEN:
        raise SystemExit("Defina KDESIGNER_BRIDGE_TOKEN antes de iniciar o worker.")

    print(f"[Antigravity Worker] Conectado a {KDESIGNER_URL} como {WORKER_ID}")
    while True:
        try:
            pending = api_request("GET", "/api/bridge/jobs/pending")
            for job in pending.get("jobs", []):
                job_id = job["id"]
                print(f"[Antigravity Worker] Assumindo job {job_id}: {job['prompt']}")
                try:
                    api_request("POST", f"/api/bridge/jobs/{job_id}/claim", {"workerId": WORKER_ID})
                    scene = generate_scene_with_antigravity(job)
                    api_request(
                        "POST",
                        f"/api/bridge/jobs/{job_id}/deliver",
                        {"scene": scene, "workerId": WORKER_ID},
                    )
                    print(f"[Antigravity Worker] Arte entregue com sucesso para job {job_id}")
                except Exception as job_err:
                    print(f"[Antigravity Worker] Erro no job {job_id}: {job_err}")
                    try:
                        api_request(
                            "POST",
                            f"/api/bridge/jobs/{job_id}/fail",
                            {"error": str(job_err)},
                        )
                    except Exception:
                        pass
        except urllib.error.URLError as conn_err:
            print(f"[Antigravity Worker] Falha de conexão: {conn_err}")
        except Exception as err:
            print(f"[Antigravity Worker] Erro inesperado: {err}")

        time.sleep(POLL_INTERVAL)


if __name__ == "__main__":
    main()
