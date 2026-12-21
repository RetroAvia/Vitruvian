#!/usr/bin/env python3
"""
Cos'è: Generatore resumabile di voci italiane calme per la meditazione e il respiro
in Vitruvian, basato su Gemini 3.8 Flash TTS (`v1beta`, Free Tier) + Voice Design +
mastering studio via FFmpeg (MP3 24 kHz mono 48 kbps, -18 LUFS).

Uso:
    python scripts/generate-meditation-voice.py --voice aura
    python scripts/generate-meditation-voice.py --voice enea
    python scripts/generate-meditation-voice.py --voice all
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
OUT_ROOT = ROOT / "public" / "audio" / "meditation"
CACHE_PATH = Path(__file__).resolve().parent / ".voice-cache.json"

FALLBACK_KEY_FILES = [
    Path(r"C:\Progetti\RetroAvia-OS\.env.local"),
    Path(r"C:\Progetti\RetroAvia-Reel\.env"),
]

FALLBACK_FFMPEG = Path(
    r"C:\Program Files\MediaHuman\YouTube to MP3 Converter\ffmpeg\ffmpeg.exe"
)

PRIMARY_MODEL = "gemini-3.8-flash-tts"
FALLBACK_MODEL = "gemini-3.8-flash-lite-tts"

API_BASE = "https://generativelanguage.googleapis.com/v1beta"
HTTP_TIMEOUT_SEC = 40
RETRY_DELAYS = [5, 12, 25, 45]
INTER_CLIP_SLEEP = 2.0

STYLE_DEFAULT = "slow, soft, warm and deeply calming"
STYLE_SLEEP = "very slow, hushed, gentle and soothing"
STYLE_BREATH = "soft, calm, single spoken cue only, no sighing or breathing sounds"

SINGLE_WORD_BREATH_MAX_DUR: dict[str, float] = {
    "breath_double_inhale": 1.05,
    "breath_inhale": 2.0,
    "breath_exhale": 2.0,
    "breath_exhale_long": 2.4,
    "breath_hold": 2.0,
    "breath_pause": 2.0,
}

VOICE_PROFILES: dict[str, dict[str, str]] = {
    "aura": {
        "display_name": "Vitruvian Aura Meditation IT",
        "gender": "female",
        "language_code": "it-IT",
        "prompt": (
            "A warm, soothing Italian mindfulness guide in her mid-30s with a clean "
            "neutral Italian accent, a soft velvety mezzo-soprano timbre, gentle breathy "
            "warmth, and a slow, unhurried, deeply calming meditative cadence."
        ),
        "fallback_prebuilt": "it-it-storyteller-4",
        "edge_voice": "it-IT-IsabellaNeural",
        "edge_rate": "-18%",
        "edge_pitch": "-3Hz",
    },
    "enea": {
        "display_name": "Vitruvian Enea Meditation IT",
        "gender": "male",
        "language_code": "it-IT",
        "prompt": (
            "A calm, grounded Italian meditation teacher in his late 30s with a clean "
            "neutral Italian accent, a warm low baritone voice, soft intimate presence, "
            "and a slow, steady, deeply reassuring meditative cadence."
        ),
        "fallback_prebuilt": "it-it-storyteller-1",
        "edge_voice": "it-IT-DiegoNeural",
        "edge_rate": "-22%",
        "edge_pitch": "-6Hz",
    },
}


def build_clip_catalog() -> list[tuple[str, str, str]]:
    """Restituisce la lista ordinata (clip_id, transcript, style) — 66 clip totali."""
    clips: list[tuple[str, str, str]] = [
        # 2 clip condivise
        (
            "prep_intro",
            "Trova una posizione comoda. <short pause> Lascia scendere le spalle <short pause> e chiudi dolcemente gli occhi.",
            STYLE_DEFAULT,
        ),
        (
            "voice_preview",
            "Benvenuto nel tuo spazio di quiete. <short pause> Fai un respiro lento e profondo, <short pause> e lascia andare ogni tensione.",
            STYLE_DEFAULT,
        ),
        # 7 cue respiro (BreathingPlayer)
        ("breath_inhale", "Inspira.", STYLE_BREATH),
        ("breath_double_inhale", "Ancora.", STYLE_BREATH),
        ("breath_exhale_long", "Espira lungo.", STYLE_BREATH),
        ("breath_exhale", "Espira.", STYLE_BREATH),
        ("breath_hold", "Trattieni.", STYLE_BREATH),
        ("breath_pause", "Pausa.", STYLE_BREATH),
        (
            "breath_done",
            "Ottimo lavoro. <short pause> Torna al tuo respiro naturale.",
            STYLE_BREATH,
        ),
        # 1. breath_anchor (5)
        (
            "breath_anchor_0",
            "Arrivo e postura. <short pause> Senti il peso del corpo sulla sedia o sul cuscino. <short pause> Lascia cadere le spalle e ammorbidisci la mandibola.",
            STYLE_DEFAULT,
        ),
        (
            "breath_anchor_1",
            "Individua l'ancora. <short pause> Porta l'attenzione al punto in cui senti il respiro più chiaro: narici, petto o addome. <short pause> Non forzarlo.",
            STYLE_DEFAULT,
        ),
        (
            "breath_anchor_2",
            "Conteggio da uno a dieci. <short pause> Conta mentalmente uno alla fine dell'espirazione, due alla successiva. <short pause> Se perdi il conto, torna gentilmente a uno.",
            STYLE_DEFAULT,
        ),
        (
            "breath_anchor_3",
            "Nota la distrazione senza giudizio. <short pause> Quando compare un pensiero, sorridi interiormente: hai appena allenato il muscolo della presenza. <short pause> Torna al respiro.",
            STYLE_DEFAULT,
        ),
        (
            "breath_anchor_4",
            "Chiusura e apertura. <short pause> Lascia andare il conteggio. <short pause> Percepisci l'intera stanza intorno a te prima di riaprire lentamente gli occhi.",
            STYLE_DEFAULT,
        ),
        # 2. body_scan_basic (6)
        (
            "body_scan_basic_0",
            "Contatto e sostegno. <short pause> Lascia che il pavimento o la sedia sostengano tutto il peso. <short pause> Non devi reggere nulla adesso.",
            STYLE_DEFAULT,
        ),
        (
            "body_scan_basic_1",
            "Fronte, occhi e mandibola. <short pause> Spiana lo spazio tra le sopracciglia, rilassa le palpebre e stacca leggermente i denti, lasciando scendere la lingua.",
            STYLE_DEFAULT,
        ),
        (
            "body_scan_basic_2",
            "Collo e spalle. <short pause> Nota se le spalle sono alte. <short pause> Ad ogni espirazione, lasciale scivolare un centimetro più in basso.",
            STYLE_DEFAULT,
        ),
        (
            "body_scan_basic_3",
            "Torace, mani e addome. <short pause> Allarga il respiro fino alla pancia. <short pause> Senti il palmo delle mani caldo e pesante.",
            STYLE_DEFAULT,
        ),
        (
            "body_scan_basic_4",
            "Bacino, gambe e piedi. <short pause> Rilassa cosce, polpacci e piante dei piedi. <short pause> Ogni muscolo può spegnere la guardia per qualche minuto.",
            STYLE_DEFAULT,
        ),
        (
            "body_scan_basic_5",
            "Corpo intero. <short pause> Percepisci il corpo come un unico campo calmo che respira. <short pause> Muovi lentamente dita di mani e piedi.",
            STYLE_DEFAULT,
        ),
        # 3. stress_labeling (5)
        (
            "stress_labeling_0",
            "Fermata intenzionale. <short pause> Concediti questa breve tregua. <short pause> Per i prossimi minuti non esiste nessun compito da risolvere.",
            STYLE_DEFAULT,
        ),
        (
            "stress_labeling_1",
            "Ascolto esterno. <short pause> Nota i suoni presenti senza analizzarli. <short pause> Quando ne riconosci uno, etichettalo piano: suono.",
            STYLE_DEFAULT,
        ),
        (
            "stress_labeling_2",
            "Etichetta il pensiero. <short pause> Quando emerge una preoccupazione o un elenco di cose da fare, nomina semplicemente: pensiero, pianificazione, o tensione.",
            STYLE_DEFAULT,
        ),
        (
            "stress_labeling_3",
            "Ritorno alla base. <short pause> Dopo l'etichetta, riporta subito l'attenzione al contatto dei piedi a terra e all'aria che esce dal naso.",
            STYLE_DEFAULT,
        ),
        (
            "stress_labeling_4",
            "Scegli il prossimo passo. <short pause> Chiediti: qual è l'unica cosa utile che voglio fare subito dopo? <short pause> Lascia andare il resto.",
            STYLE_DEFAULT,
        ),
        # 4. sleep_winddown (5)
        (
            "sleep_winddown_0",
            "Chiusura della giornata. <short pause> Ciò che doveva essere fatto oggi è ormai concluso. <short pause> Ciò che resta può aspettare serenamente domani mattina.",
            STYLE_SLEEP,
        ),
        (
            "sleep_winddown_1",
            "Espirazione allungata. <short pause> Inspira morbido per quattro tempi ed espira lento per sei. <short pause> Lascia che la bocca si ammorbidisca.",
            STYLE_SLEEP,
        ),
        (
            "sleep_winddown_2",
            "Pesantezza calda. <short pause> Immagina un'onda tiepida che rende pesanti palpebre, spalle, bacino e talloni, uno dopo l'altro.",
            STYLE_SLEEP,
        ),
        (
            "sleep_winddown_3",
            "Conto alla rovescia. <short pause> Scendi mentalmente da dieci a uno seguendo ogni espirazione. <short pause> Se ti perdi o ti assopisci, va benissimo così.",
            STYLE_SLEEP,
        ),
        (
            "sleep_winddown_4",
            "Riposo profondo. <short pause> Lascia andare ogni tecnica. <short pause> Affida il corpo alla quiete della notte.",
            STYLE_SLEEP,
        ),
        # 5. samatha_focus (5)
        (
            "samatha_focus_0",
            "Stabilizzazione iniziale. <short pause> Allinea la postura e fai tre respiri pieni. <short pause> Rilascia ogni fretta di arrivare a un risultato.",
            STYLE_DEFAULT,
        ),
        (
            "samatha_focus_1",
            "Risoluzione sensoriale. <short pause> Restringi il fuoco all'ingresso delle narici. <short pause> Nota temperatura, attrito e pausa tra inspirazione ed espirazione.",
            STYLE_DEFAULT,
        ),
        (
            "samatha_focus_2",
            "Vigilanza periferica. <short pause> Mantieni il respiro nitido al centro mentre lasci sullo sfondo la consapevolezza dell'ambiente.",
            STYLE_DEFAULT,
        ),
        (
            "samatha_focus_3",
            "Sottigliezza e calma. <short pause> Cogli l'esatto istante in cui l'attenzione inizia a deviare e riportala prima che diventi una storia mentale.",
            STYLE_DEFAULT,
        ),
        (
            "samatha_focus_4",
            "Integrazione. <short pause> Espandi gradualmente lo sguardo interiore a tutto il corpo, mantenendo questa limpidezza stabile.",
            STYLE_DEFAULT,
        ),
        # 6. nsdr_recovery (6)
        (
            "nsdr_recovery_0",
            "Soglia di quiete. <short pause> Chiudi gli occhi e fissa un'intenzione semplice: questo tempo serve esclusivamente a ricaricare il mio sistema nervoso.",
            STYLE_SLEEP,
        ),
        (
            "nsdr_recovery_1",
            "Doppio sospiro di scarico. <short pause> Esegui tre sospiri fisiologici: doppio inspiro nasale seguito da una lunga espirazione dalla bocca.",
            STYLE_SLEEP,
        ),
        (
            "nsdr_recovery_2",
            "Rotazione rapida lato destro. <short pause> Sfiora con l'attenzione pollice destro, dita, polso, avambraccio, spalla, fianco, gamba e piede destro.",
            STYLE_SLEEP,
        ),
        (
            "nsdr_recovery_3",
            "Rotazione rapida lato sinistro. <short pause> Ora lato sinistro: mano, braccio, spalla, fianco, coscia, ginocchio, polpaccio e dita del piede sinistro.",
            STYLE_SLEEP,
        ),
        (
            "nsdr_recovery_4",
            "Respiro e peso. <short pause> Senti insieme entrambi gli emisferi del corpo sprofondare. <short pause> Osserva il silenzio tra la fine dell'espiro e il nuovo inspiro.",
            STYLE_SLEEP,
        ),
        (
            "nsdr_recovery_5",
            "Emersione lucida. <short pause> Riporta energia nelle dita, fai un respiro vitale e riapri gli occhi pronto a ripartire con calma.",
            STYLE_DEFAULT,
        ),
        # 7. rain_emotions (5)
        (
            "rain_emotions_0",
            "Preparazione. <short pause> Rallenta il respiro. <short pause> Porta alla mente una tensione leggera o moderata che senti oggi, senza esagerarla.",
            STYLE_DEFAULT,
        ),
        (
            "rain_emotions_1",
            "Riconosci. <short pause> Dai un nome onesto a ciò che c'è adesso: questa è pressione, c'è inquietudine, c'è stanchezza.",
            STYLE_DEFAULT,
        ),
        (
            "rain_emotions_2",
            "Accetta che esista. <short pause> Smetti per un minuto di lottare contro questa sensazione. <short pause> Dille mentalmente: posso stare con questo per qualche respiro.",
            STYLE_DEFAULT,
        ),
        (
            "rain_emotions_3",
            "Indaga nel corpo. <short pause> Dove la senti fisicamente? Gola, petto, stomaco? <short pause> È calda, stretta, pulsante, pesante? Osservala da scienziato curioso.",
            STYLE_DEFAULT,
        ),
        (
            "rain_emotions_4",
            "Non identificazione. <short pause> Nota che la sensazione è un evento che passa dentro la tua consapevolezza, non è chi sei. <short pause> Lasciala respirare e dissolversi.",
            STYLE_DEFAULT,
        ),
        # 8. athlete_visualization (5)
        (
            "athlete_visualization_0",
            "Calibrazione fisiologica. <short pause> Tre respiri regolari quattro, quattro, quattro, quattro per abbassare l'eccesso di adrenalina e accendere nitidezza.",
            STYLE_DEFAULT,
        ),
        (
            "athlete_visualization_1",
            "Scena in prima persona. <short pause> Visualizza l'ambiente della prova attraverso i tuoi occhi: luce, suoni, appoggio dei piedi, postura pronta.",
            STYLE_DEFAULT,
        ),
        (
            "athlete_visualization_2",
            "Esecuzione impeccabile. <short pause> Vedi te stesso compiere ogni passo chiave con ritmo fluido, tecnica precisa e mandibola rilassata.",
            STYLE_DEFAULT,
        ),
        (
            "athlete_visualization_3",
            "Gestione dell'imprevisto. <short pause> Immagina un piccolo ostacolo o dubbio. <short pause> Nota come resti calmo, respiri una volta e riprendi subito il controllo.",
            STYLE_DEFAULT,
        ),
        (
            "athlete_visualization_4",
            "Ancoraggio. <short pause> Senti la sicurezza tranquilla nel petto. <short pause> Porta questa stessa presenza nella realtà appena apri gli occhi.",
            STYLE_DEFAULT,
        ),
        # 9. open_monitoring (5)
        (
            "open_monitoring_0",
            "Base stabile. <short pause> Radica il bacino e allunga la corona della testa. <short pause> Inizia con pochi minuti di respiro chiaro per raccogliere la mente.",
            STYLE_DEFAULT,
        ),
        (
            "open_monitoring_1",
            "Apertura del campo. <short pause> Sciogli il fuoco ristretto sul respiro. <short pause> Lascia che l'attenzione diventi vasta come la stanza.",
            STYLE_DEFAULT,
        ),
        (
            "open_monitoring_2",
            "Osservazione senza scelta. <short pause> Un suono, un formicolio, un pensiero: ognuno appare, dura un istante e svanisce da solo. <short pause> Non trattenere nulla, non spingere via nulla.",
            STYLE_DEFAULT,
        ),
        (
            "open_monitoring_3",
            "Nota chi osserva. <short pause> Quando noti che ti sei perso in una storia, nota anche il silenzio limpido che ha reso possibile accorgersene.",
            STYLE_DEFAULT,
        ),
        (
            "open_monitoring_4",
            "Rientro graduale. <short pause> Torna per tre respiri pieni alle sensazioni fisiche di mani e piedi prima della campana finale.",
            STYLE_DEFAULT,
        ),
        # 10. vipassana_equanimity (5)
        (
            "vipassana_equanimity_0",
            "Anapana preparatoria. <short pause> Affila l'attenzione nella zona del labbro superiore e delle narici. <short pause> Osserva solo il contatto dell'aria pura.",
            STYLE_DEFAULT,
        ),
        (
            "vipassana_equanimity_1",
            "Scansione sottile discendente. <short pause> Scendi millimetro per millimetro dalla sommità del capo, viso, spalle, braccia, tronco, gambe. <short pause> Nota vibrazione, calore, densità o assenza di sensazione.",
            STYLE_DEFAULT,
        ),
        (
            "vipassana_equanimity_2",
            "Scansione ascendente. <short pause> Risali dai piedi verso la testa con lo stesso passo equanime: né attrazione per ciò che piace, né avversione per il fastidio.",
            STYLE_DEFAULT,
        ),
        (
            "vipassana_equanimity_3",
            "Impermanenza. <short pause> Osserva una sensazione intensa senza etichettarla come dolore o fastidio: cogline il mutamento continuo, istante per istante.",
            STYLE_DEFAULT,
        ),
        (
            "vipassana_equanimity_4",
            "Equanimità conclusiva. <short pause> Riposa nella percezione aperta e immobile del corpo intero fino ai tre rintocchi finali.",
            STYLE_DEFAULT,
        ),
        # 11. metta_advanced (5)
        (
            "metta_advanced_0",
            "Presenza nel petto. <short pause> Rallenta il respiro e porta attenzione allo spazio attorno allo sterno. <short pause> Non forzare emozioni artificiali: coltiva solo l'intenzione.",
            STYLE_DEFAULT,
        ),
        (
            "metta_advanced_1",
            "Verso te stesso. <short pause> Ripeti mentalmente con sincerità: possa io stare al sicuro. <short pause> Possa io avere lucidità e pace. <short pause> Possa io vivere con forza gentile.",
            STYLE_DEFAULT,
        ),
        (
            "metta_advanced_2",
            "Persona cara o neutra. <short pause> Richiama una persona cara e poi una persona neutra incontrata oggi. <short pause> Estendi la stessa augurante stabilità senza aspettative.",
            STYLE_DEFAULT,
        ),
        (
            "metta_advanced_3",
            "Sfida o attrito. <short pause> Se ti senti saldo, richiama una situazione difficile recente. <short pause> Riconosci la comune vulnerabilità umana e sciogli la contrazione.",
            STYLE_DEFAULT,
        ),
        (
            "metta_advanced_4",
            "Irradiazione ampia. <short pause> Lascia che il senso di apertura includa tutti gli esseri presenti nello spazio intorno a te e oltre.",
            STYLE_DEFAULT,
        ),
    ]
    assert len(clips) == 66, f"Expected 66 clips, got {len(clips)}"
    return clips


def resolve_api_key() -> str:
    env_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if env_key:
        return env_key
    for path in FALLBACK_KEY_FILES:
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = line.strip()
            if s.startswith("GEMINI_API_KEY="):
                val = s.split("=", 1)[1].strip().strip('"').strip("'")
                if len(val) > 10:
                    return val
    raise RuntimeError("GEMINI_API_KEY non trovata nell'ambiente né nei file .env locali.")


def resolve_ffmpeg() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    if FALLBACK_FFMPEG.exists():
        return str(FALLBACK_FFMPEG)
    raise RuntimeError("FFmpeg non trovato.")


def load_voice_cache() -> dict[str, Any]:
    if CACHE_PATH.exists():
        try:
            return json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_voice_cache(cache: dict[str, Any]) -> None:
    CACHE_PATH.write_text(json.dumps(cache, indent=2), encoding="utf-8")


def rest_post_json(url: str, api_key: str, payload: dict[str, Any], timeout: int = HTTP_TIMEOUT_SEC) -> dict[str, Any]:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
            "Connection": "close",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw)


def extract_audio_b64(response_json: dict[str, Any]) -> str | None:
    steps = response_json.get("steps") or []
    found: str | None = None
    for step in steps:
        if step.get("type") != "model_output":
            continue
        for item in step.get("content") or []:
            if item.get("type") == "audio" and item.get("data"):
                found = item["data"]
    return found


def get_or_create_voice_id(api_key: str, voice_key: str, model: str) -> str:
    profile = VOICE_PROFILES[voice_key]
    cache = load_voice_cache()
    cached_id = cache.get(voice_key, {}).get("id")
    if isinstance(cached_id, str) and cached_id.strip():
        print(f"[{voice_key}] Uso voice_id salvato in cache: {cached_id}", flush=True)
        return cached_id.strip()

    print(f"[{voice_key}] Creo voce personalizzata via Gemini Voice Design (REST)...", flush=True)
    try:
        data = rest_post_json(
            f"{API_BASE}/voices",
            api_key,
            {
                "store": True,
                "voice": {
                    "model": model,
                    "type": "prompted",
                    "display_name": profile["display_name"],
                    "gender": profile["gender"],
                    "language_code": profile["language_code"],
                    "prompted": {"input": profile["prompt"]},
                },
            },
            timeout=60,
        )
        vid = data.get("id")
        if not vid:
            raise RuntimeError("POST /v1beta/voices non ha restituito un id valido")
        cache[voice_key] = {
            "id": vid,
            "type": "prompted",
            "model": model,
            "display_name": profile["display_name"],
        }
        save_voice_cache(cache)
        print(f"[{voice_key}] Voce personalizzata creata: {vid}", flush=True)
        return vid
    except Exception as exc:
        err_str = str(exc)
        print(
            f"[{voice_key}] Avviso: Voice Design fallito ({type(exc).__name__}: {err_str[:220]}). "
            f"Uso voce italiana prebuilt di fallback: {profile['fallback_prebuilt']}",
            flush=True,
        )
        vid = profile["fallback_prebuilt"]
        cache[voice_key] = {"id": vid, "type": "prebuilt_fallback"}
        save_voice_cache(cache)
        return vid


def is_daily_quota_error(msg: str) -> bool:
    low = msg.lower()
    return any(
        token in low
        for token in [
            "perday",
            "per_day",
            "daily quota",
            "quota exceeded for metric",
            "generate_requests_per_model_per_day",
            "requests per day",
            "rpd",
        ]
    )


def is_retryable_status(status: int, msg: str) -> bool:
    if status in (429, 500, 502, 503, 504):
        return True
    low = msg.lower()
    return any(token in low for token in ["resource_exhausted", "temporarily unavailable", "deadline", "timeout"])


def synthesize_wav_bytes(
    api_key: str,
    model_state: dict[str, str],
    voice_id: str,
    text: str,
    style: str,
) -> bytes:
    """Esegue TTS REST con timeout esplicito, retry/backoff e switch automatico a Lite su RPD."""
    last_err: Exception | None = None
    for attempt in range(len(RETRY_DELAYS) + 1):
        current_model = model_state["model"]
        payload = {
            "model": current_model,
            "input": [
                {
                    "type": "user_input",
                    "content": [
                        {
                            "type": "text",
                            "text": text,
                            "annotations": [
                                {
                                    "type": "speech_metadata",
                                    "style": style,
                                }
                            ],
                        }
                    ],
                }
            ],
            "response_format": {"type": "audio"},
            "generation_config": {
                "speech_config": [
                    {"voice": voice_id},
                ]
            },
        }
        try:
            resp_json = rest_post_json(f"{API_BASE}/interactions", api_key, payload, timeout=HTTP_TIMEOUT_SEC)
            b64 = extract_audio_b64(resp_json)
            if not b64:
                raise RuntimeError(f"Nessun audio restituito (status={resp_json.get('status')})")
            return base64.b64decode(b64)
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")[:400]
            msg = f"HTTP {exc.code}: {err_body}"
            last_err = RuntimeError(msg)
            if is_daily_quota_error(err_body) and current_model == PRIMARY_MODEL:
                print(
                    f"  Quota giornaliera esaurita su {PRIMARY_MODEL}; passo a {FALLBACK_MODEL}...",
                    flush=True,
                )
                model_state["model"] = FALLBACK_MODEL
                continue
            if is_daily_quota_error(err_body):
                raise RuntimeError(f"Quota giornaliera esaurita anche su {current_model}: {msg}") from exc
            if is_retryable_status(exc.code, err_body) and attempt < len(RETRY_DELAYS):
                wait_s = RETRY_DELAYS[attempt]
                print(
                    f"  {msg[:160]} — retry {attempt + 1}/{len(RETRY_DELAYS)} tra {wait_s}s",
                    flush=True,
                )
                time.sleep(wait_s)
                continue
            raise last_err from exc
        except Exception as exc:
            last_err = exc
            if attempt < len(RETRY_DELAYS):
                wait_s = RETRY_DELAYS[attempt]
                print(
                    f"  Errore rete ({type(exc).__name__}: {str(exc)[:140]}) — retry {attempt + 1}/{len(RETRY_DELAYS)} tra {wait_s}s",
                    flush=True,
                )
                time.sleep(wait_s)
                continue
            raise
    assert last_err is not None
    raise last_err


def probe_duration(ffmpeg_bin: str, mp3_path: Path) -> float:
    probe = subprocess.run(
        [ffmpeg_bin, "-hide_banner", "-i", str(mp3_path)],
        capture_output=True,
        text=True,
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", probe.stderr)
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def maybe_trim_breath_cue(ffmpeg_bin: str, mp3_path: Path, clip_id: str, dur: float) -> float:
    max_dur = SINGLE_WORD_BREATH_MAX_DUR.get(clip_id)
    if max_dur is None or dur <= max_dur:
        return dur

    sil = subprocess.run(
        [
            ffmpeg_bin,
            "-hide_banner",
            "-i",
            str(mp3_path),
            "-af",
            "silencedetect=noise=-35dB:d=0.15",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    )
    starts = [float(x) for x in re.findall(r"silence_start:\s*([\d.]+)", sil.stderr)]
    # Prende la prima pausa dopo almeno 0.35s di parlato
    cut_at = next((s + 0.05 for s in starts if s >= 0.35), max_dur)
    cut_at = min(cut_at, max_dur)

    trim_tmp = mp3_path.with_suffix(".trim.mp3")
    res = subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(mp3_path),
            "-t",
            f"{cut_at:.3f}",
            "-af",
            "areverse,afade=t=in:st=0:d=0.06,areverse",
            "-ar",
            "24000",
            "-ac",
            "1",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "48k",
            str(trim_tmp),
        ],
        capture_output=True,
        text=True,
    )
    if res.returncode == 0 and trim_tmp.exists() and trim_tmp.stat().st_size >= 1000:
        trim_tmp.replace(mp3_path)
        new_dur = probe_duration(ffmpeg_bin, mp3_path)
        print(f"[auto-trim {dur:.2f}s->{new_dur:.2f}s]", end=" ", flush=True)
        return new_dur
    if trim_tmp.exists():
        trim_tmp.unlink(missing_ok=True)
    return dur


def record_clip_engine(cache: dict[str, Any], voice_key: str, clip_id: str, engine: str) -> None:
    engines = cache.setdefault("clip_engines", {})
    voice_map = engines.setdefault(voice_key, {})
    voice_map[clip_id] = engine
    save_voice_cache(cache)


def sanitize_text_for_edge(text: str) -> str:
    # Converte <short pause> in pausa naturale senza mai far pronunciare il tag
    cleaned = re.sub(r"\s*<short pause>\s*", "...\n", text)
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    cleaned = re.sub(r"[ \t]+", " ", cleaned).strip()
    return cleaned


def synthesize_edge_audio_file(
    voice_name: str,
    text: str,
    rate: str,
    pitch: str,
    out_raw_mp3: Path,
) -> None:
    import edge_tts

    spoken = sanitize_text_for_edge(text)

    async def _run() -> None:
        comm = edge_tts.Communicate(text=spoken, voice=voice_name, rate=rate, pitch=pitch)
        await comm.save(str(out_raw_mp3))

    asyncio.run(_run())


def master_audio_to_mp3(
    ffmpeg_bin: str,
    input_path: Path,
    out_mp3: Path,
    clip_id: str,
    min_bytes: int,
) -> float:
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    tmp_mp3 = out_mp3.with_suffix(".tmp.mp3")
    try:
        cmd = [
            ffmpeg_bin,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(input_path),
            "-af",
            (
                "highpass=f=75,"
                "equalizer=f=180:width_type=o:width=1.2:g=1.5,"
                "equalizer=f=6500:width_type=o:width=1.5:g=-1.5,"
                "loudnorm=I=-18:TP=-2:LRA=9,"
                "afade=t=in:st=0:d=0.03,"
                "areverse,afade=t=in:st=0:d=0.04,areverse"
            ),
            "-ar",
            "24000",
            "-ac",
            "1",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "48k",
            str(tmp_mp3),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"ffmpeg fallito ({res.returncode}): {res.stderr[:400]}")

        size = tmp_mp3.stat().st_size
        if size < min_bytes:
            raise RuntimeError(f"MP3 troppo piccolo ({size} byte < {min_bytes})")

        tmp_mp3.replace(out_mp3)
        dur = probe_duration(ffmpeg_bin, out_mp3)
        if dur <= 0.1:
            raise RuntimeError(f"Durata MP3 non valida: {dur}s")
        dur = maybe_trim_breath_cue(ffmpeg_bin, out_mp3, clip_id, dur)
        return dur
    finally:
        if tmp_mp3.exists():
            try:
                tmp_mp3.unlink()
            except OSError:
                pass


def master_wav_to_mp3(ffmpeg_bin: str, wav_bytes: bytes, out_mp3: Path, clip_id: str, min_bytes: int) -> float:
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    tmp_wav_fd, tmp_wav_str = tempfile.mkstemp(suffix=".tmp.wav", dir=str(out_mp3.parent))
    tmp_wav = Path(tmp_wav_str)
    try:
        with os.fdopen(tmp_wav_fd, "wb") as f:
            f.write(wav_bytes)
        return master_audio_to_mp3(ffmpeg_bin, tmp_wav, out_mp3, clip_id, min_bytes)
    finally:
        if tmp_wav.exists():
            try:
                tmp_wav.unlink()
            except OSError:
                pass


def master_edge_clip(
    ffmpeg_bin: str,
    voice_profile: dict[str, str],
    text: str,
    out_mp3: Path,
    clip_id: str,
    min_bytes: int,
    rate_override: str | None = None,
    pitch_override: str | None = None,
) -> float:
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    tmp_fd, tmp_str = tempfile.mkstemp(suffix=".edge.mp3", dir=str(out_mp3.parent))
    os.close(tmp_fd)
    tmp_raw = Path(tmp_str)
    try:
        rate = rate_override or voice_profile["edge_rate"]
        pitch = pitch_override or voice_profile["edge_pitch"]
        # Per i cue singoli di respiro teniamo ritmo leggermente più compatto
        if clip_id in SINGLE_WORD_BREATH_MAX_DUR and not rate_override:
            rate = "-10%"
        synthesize_edge_audio_file(
            voice_name=voice_profile["edge_voice"],
            text=text,
            rate=rate,
            pitch=pitch,
            out_raw_mp3=tmp_raw,
        )
        return master_audio_to_mp3(ffmpeg_bin, tmp_raw, out_mp3, clip_id, min_bytes)
    finally:
        if tmp_raw.exists():
            try:
                tmp_raw.unlink()
            except OSError:
                pass


def generate_voice(
    api_key: str | None,
    ffmpeg_bin: str,
    voice_key: str,
    model_state: dict[str, str],
    engine: str = "auto",
    upgrade_gemini: bool = False,
    force: bool = False,
    only_ids: set[str] | None = None,
    edge_rate: str | None = None,
    edge_pitch: str | None = None,
) -> int:
    clips = build_clip_catalog()
    if only_ids:
        clips = [c for c in clips if c[0] in only_ids]
        if not clips:
            raise RuntimeError(f"Nessuna clip corrispondente a --only: {sorted(only_ids)}")

    profile = VOICE_PROFILES[voice_key]
    out_dir = OUT_ROOT / voice_key
    out_dir.mkdir(parents=True, exist_ok=True)
    cache = load_voice_cache()
    clip_engines = cache.setdefault("clip_engines", {}).setdefault(voice_key, {})

    use_gemini = engine in ("auto", "gemini")
    gemini_exhausted = False
    voice_id: str | None = None
    if use_gemini:
        if not api_key:
            if engine == "gemini":
                raise RuntimeError("GEMINI_API_KEY richiesta per --engine gemini.")
            print(f"[{voice_key}] Nessuna GEMINI_API_KEY: uso --engine edge.", flush=True)
            gemini_exhausted = True
        else:
            voice_id = get_or_create_voice_id(api_key, voice_key, model_state["model"])

    total = len(clips)
    generated = 0
    skipped = 0
    for idx, (clip_id, text, style) in enumerate(clips, start=1):
        out_mp3 = out_dir / f"{clip_id}.mp3"
        min_bytes = 1000 if clip_id == "breath_double_inhale" else 2000
        existing_engine = clip_engines.get(clip_id)
        exists_ok = out_mp3.exists() and out_mp3.stat().st_size >= min_bytes

        if exists_ok and not force:
            if upgrade_gemini and existing_engine == "edge-neural" and use_gemini and not gemini_exhausted:
                pass  # sovrascrive con Gemini puro
            else:
                skipped += 1
                continue

        t0 = time.time()
        chosen_engine = "edge-neural"
        if use_gemini and not gemini_exhausted and api_key and voice_id:
            print(f"[{voice_key}] ({idx}/{total}) {clip_id} [{model_state['model']}]...", end=" ", flush=True)
            try:
                wav_bytes = synthesize_wav_bytes(api_key, model_state, voice_id, text, style)
                dur = master_wav_to_mp3(ffmpeg_bin, wav_bytes, out_mp3, clip_id=clip_id, min_bytes=min_bytes)
                chosen_engine = "gemini-3.8-tts"
                record_clip_engine(cache, voice_key, clip_id, chosen_engine)
                size_kb = out_mp3.stat().st_size / 1024
                print(f"OK {dur:.2f}s ({size_kb:.1f} KB) [{time.time() - t0:.1f}s]", flush=True)
                generated += 1
                if idx < total:
                    time.sleep(INTER_CLIP_SLEEP)
                continue
            except Exception as exc:
                if engine == "gemini":
                    raise
                if "quota giornaliera" in str(exc).lower():
                    print(f"\n[{voice_key}] Quota Gemini esaurita oggi: continuo con neural masterizzato (Edge-TTS).", flush=True)
                    gemini_exhausted = True
                else:
                    raise

        print(f"[{voice_key}] ({idx}/{total}) {clip_id} [edge:{profile['edge_voice']}]...", end=" ", flush=True)
        dur = master_edge_clip(
            ffmpeg_bin=ffmpeg_bin,
            voice_profile=profile,
            text=text,
            out_mp3=out_mp3,
            clip_id=clip_id,
            min_bytes=min_bytes,
            rate_override=edge_rate,
            pitch_override=edge_pitch,
        )
        record_clip_engine(cache, voice_key, clip_id, chosen_engine)
        size_kb = out_mp3.stat().st_size / 1024
        print(f"OK {dur:.2f}s ({size_kb:.1f} KB) [{time.time() - t0:.1f}s]", flush=True)
        generated += 1

    total_bytes = sum(p.stat().st_size for p in out_dir.glob("*.mp3"))
    print(
        f"[{voice_key}] Completato: {generated} nuove, {skipped} saltate, "
        f"{total_bytes / (1024 * 1024):.2f} MB totali in {out_dir}",
        flush=True,
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--voice", choices=["aura", "enea", "all"], required=True)
    parser.add_argument("--engine", choices=["auto", "gemini", "edge"], default="auto")
    parser.add_argument("--model", default=PRIMARY_MODEL, choices=[PRIMARY_MODEL, FALLBACK_MODEL])
    parser.add_argument("--upgrade-gemini", action="store_true", help="Rigenera con Gemini le clip attualmente marchiate edge-neural")
    parser.add_argument("--force", action="store_true", help="Rigenera anche le clip già presenti")
    parser.add_argument("--only", default="", help="Lista separata da virgole di clip_id da generare")
    parser.add_argument("--rate", default=None, help="Override rate Edge-TTS (es. -16%%)")
    parser.add_argument("--pitch", default=None, help="Override pitch Edge-TTS (es. -2Hz)")
    args = parser.parse_args()

    api_key: str | None = None
    if args.engine in ("auto", "gemini"):
        try:
            api_key = resolve_api_key()
        except RuntimeError:
            if args.engine == "gemini":
                raise
            api_key = None

    ffmpeg_bin = resolve_ffmpeg()
    print(f"FFmpeg: {ffmpeg_bin} | engine={args.engine}", flush=True)

    only_ids = {s.strip() for s in args.only.split(",") if s.strip()} if args.only else None
    model_state = {"model": args.model}
    targets = ["aura", "enea"] if args.voice == "all" else [args.voice]

    for vk in targets:
        generate_voice(
            api_key=api_key,
            ffmpeg_bin=ffmpeg_bin,
            voice_key=vk,
            model_state=model_state,
            engine=args.engine,
            upgrade_gemini=args.upgrade_gemini,
            force=args.force,
            only_ids=only_ids,
            edge_rate=args.rate,
            edge_pitch=args.pitch,
        )
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        print(f"ERRORE: {type(e).__name__}: {e}", file=sys.stderr, flush=True)
        sys.exit(1)
