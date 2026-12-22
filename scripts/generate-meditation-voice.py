#!/usr/bin/env python3
"""
Cos'è: Generatore batch ottimizzato e resumabile per la voce femminile unica di
meditazione di Vitruvian ("Aura", Gemini 3.8 Flash TTS `v1beta`, Voice Design
`voice_0lgpi3haen1d`), con:
  - Cache permanente dei WAV raw di batch (`scripts/.batch-cache/`)
  - Splitter intelligente basato su programmazione dinamica sui silenzi (+ fallback
    word-timestamps via `gemini-transcribe-1`, quota separata, 0 chiamate TTS sprecate)
  - Mastering EBU R128 a 2 passaggi (-19 LUFS, -2 dBTP, LRA 5, fade-in/out morbidi)
  - Contatore richieste giornaliere + limite `--max-requests`
  - Modalità `--audit` con verifica esistenza, durata, loudness LUFS e picco dBTP

Uso:
    python scripts/generate-meditation-voice.py --voice aura --engine gemini --level shared,beginner --max-requests 10
    python scripts/generate-meditation-voice.py --voice aura --engine gemini --level intermediate --max-requests 10
    python scripts/generate-meditation-voice.py --voice aura --engine gemini --level advanced --max-requests 10
    python scripts/generate-meditation-voice.py --voice aura --audit
"""

from __future__ import annotations

import argparse
import base64
import datetime as dt
import hashlib
import json
import math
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
SCRIPTS_DIR = Path(__file__).resolve().parent
CACHE_PATH = SCRIPTS_DIR / ".voice-cache.json"
BATCH_CACHE_DIR = SCRIPTS_DIR / ".batch-cache"

FALLBACK_KEY_FILES = [
    Path(r"C:\Progetti\RetroAvia-OS\.env.local"),
    Path(r"C:\Progetti\RetroAvia-Reel\.env"),
]

FALLBACK_FFMPEG = Path(
    r"C:\Program Files\MediaHuman\YouTube to MP3 Converter\ffmpeg\ffmpeg.exe"
)

PRIMARY_MODEL = "gemini-3.8-flash-tts"
TRANSCRIBE_MODEL = "gemini-transcribe-1"
API_BASE = "https://generativelanguage.googleapis.com/v1beta"
HTTP_TIMEOUT_SEC = 120
RETRY_DELAYS = [6, 15, 30]
INTER_BATCH_SLEEP = 3.0

TARGET_LUFS = -19.0
TARGET_TP = -2.0
TARGET_LRA = 5.0

STYLE_DEFAULT = (
    "slow, soft, warm, deeply calming Italian female mindfulness guide, "
    "consistent gentle volume and unhurried meditative cadence, "
    "with long completely silent pauses between paragraphs"
)
STYLE_SLEEP = (
    "very slow, hushed, gentle and deeply soothing Italian female voice for sleep wind-down, "
    "consistent soft volume, calm steady breathing pace, "
    "with long completely silent pauses between paragraphs"
)

BATCH_SEPARATOR = "\n\n<short pause> <short pause> <short pause> <short pause> <short pause>\n\n"

# Clip già approvate in Gemini 3.8 TTS (0 richieste da spendere)
PRESERVED_GEMINI_CLIPS = [
    "voice_preview",
    "breath_inhale",
    "breath_double_inhale",
    "breath_exhale_long",
    "breath_exhale",
    "breath_hold",
    "breath_pause",
    "breath_done",
]

AURA_DEFAULT_VOICE_ID = "voice_0lgpi3haen1d"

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
    },
}


def build_batches() -> list[dict[str, Any]]:
    """Catalogo completo Aura diviso in batch intelligenti (4-5 frasi = 1 richiesta Gemini)."""
    return [
        # ── SHARED (2 batch = 2 richieste) ────────────────────────────────────
        {
            "id": "batch_shared_1",
            "level": "shared",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "prep_eyes_open",
                    "Trova una posizione comoda e tieni una luce tenue intorno a te. Lascia gli occhi aperti, con lo sguardo morbido rivolto verso il basso su un punto fermo e neutro. Appoggia bene la schiena e i piedi, lascia scendere le spalle e fai un respiro lento per entrare con calma nella pratica.",
                ),
                (
                    "prep_eyes_closed",
                    "Trova una posizione comoda in cui ti senti sostenuto e al sicuro. Quando ti senti pronto, puoi lasciare abbassare dolcemente le palpebre, oppure tenere lo sguardo socchiuso e rilassato. Appoggia bene i piedi, lascia scendere le spalle e fai un respiro lento per arrivare qui.",
                ),
                (
                    "reentry_calm_1",
                    "E ora, con molta calma, riporta dolcemente l'attenzione alla mia voce.",
                ),
                (
                    "reentry_calm_2",
                    "Senza fretta, fai un respiro morbido e torna pure qui.",
                ),
                (
                    "reentry_calm_3",
                    "Con dolcezza, riporta l'ascolto a questo momento.",
                ),
            ],
        },
        {
            "id": "batch_shared_2",
            "level": "shared",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "anchor_room_1",
                    "Con gli occhi aperti e lo sguardo morbido, concediti un attimo per notare l'ambiente reale intorno a te. La luce tranquilla, il profilo familiare della stanza, la porta, il tavolo o il letto dove sei appoggiato. Tutto è calmo e fermo. Senti di nuovo il peso del corpo sul sostegno e il ritmo regolare del tuo respiro.",
                ),
                (
                    "anchor_room_2",
                    "Se senti un po' di allerta o la voglia di controllare intorno, è del tutto normale. Lascia che lo sguardo resti morbido sul tuo punto fermo, nota la stabilità del pavimento sotto i piedi e l'aria che entra ed esce con calma. Sei al sicuro nella tua stanza.",
                ),
                (
                    "mid_presence_gentle",
                    "Se la mente si è spostata su qualche pensiero o elenco di cose da fare, nessun problema. Riprendi con calma dal prossimo respiro, lasciando scendere ancora un po' le spalle.",
                ),
                (
                    "close_eyes_open",
                    "Stiamo arrivando alla conclusione. Lascia andare ogni conteggio o sforzo e torna al tuo respiro naturale. Fai qualche respiro comodo, lascia che lo sguardo si riallarghi piano alla stanza intorno a te, muovi leggermente le dita di mani e piedi e riprendi con calma quando ti senti pronto.",
                ),
                (
                    "close_eyes_closed",
                    "Stiamo arrivando alla conclusione. Lascia andare ogni conteggio o sforzo e torna al tuo respiro naturale. Senti di nuovo il peso del corpo e i suoni tranquilli della stanza. Quando ti senti pronto, muovi lentamente le dita, fai un respiro comodo e riapri gli occhi con calma.",
                ),
            ],
        },
        # ── BEGINNER (4 batch = 4 richieste) ──────────────────────────────────
        {
            "id": "batch_beg_breath_anchor",
            "level": "beginner",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "breath_anchor_0",
                    "Cominciamo dal corpo, perché è la strada più semplice per calmare la testa. Senti il peso del bacino sulla sedia o sul cuscino e i piedi ben appoggiati. Lascia scendere le spalle di un centimetro e ammorbidisci la mandibola. Fai due espirazioni lente: è il segnale che per qualche minuto puoi abbassare la guardia.",
                ),
                (
                    "breath_anchor_1",
                    "Ora porta l'attenzione al respiro, senza cercare di cambiarlo o farlo perfetto. Scegli un punto chiaro dove lo senti meglio: l'aria fresca alle narici, il petto che si apre, oppure l'addome che si muove. Quello è il tuo punto di appoggio. Se all'inizio il respiro ti sembra un po' corto o strano perché lo stai osservando, è del tutto normale: lascialo assestare da solo.",
                ),
                (
                    "breath_anchor_2",
                    "Per aiutare la mente a restare presente, conta mentalmente uno alla fine della prossima espirazione, due a quella dopo, fino a cinque, poi ricomincia da uno. Non è una gara a non distrarti mai: il conteggio serve solo a darti un ritmo calmo e regolare.",
                ),
                (
                    "breath_anchor_3",
                    "È normalissimo che arrivino pensieri, impegni o rumori: la mente fa il suo lavoro. Ogni volta che ti accorgi di esserti distratto, non giudicarti e non spazientirti. Proprio quell'istante in cui te ne accorgi è l'allenamento vero. Riconosci con calma che eri altrove e torna al respiro successivo.",
                ),
            ],
        },
        {
            "id": "batch_beg_body_scan",
            "level": "beginner",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "body_scan_basic_0",
                    "Lo stress spesso resta nascosto nei muscoli anche quando crediamo di essere fermi. Senti il contatto della schiena, delle gambe e dei piedi con il sostegno sotto di te. Non devi tenere su nulla in questo momento: lascia che il peso si scarichi lentamente verso il basso.",
                ),
                (
                    "body_scan_basic_1",
                    "Porta un'attenzione leggera al viso. Distendi la fronte e lo spazio tra le sopracciglia. Stacca appena i denti l'uno dall'altro e lascia che la lingua riposi morbida sul fondo della bocca. Spesso la vigilanza si concentra proprio qui: basta notarla per iniziare a scioglierla.",
                ),
                (
                    "body_scan_basic_2",
                    "Scendi ora al collo e alle spalle. Senza forzare, nota se sono sollevate o rigide. Alla prossima espirazione lasciale scivolare leggermente verso il basso, insieme alle braccia e ai gomiti. Se senti un po' di rigidità o formicolio, è normale: non devi eliminare tutto subito, basta dare spazio.",
                ),
                (
                    "body_scan_basic_3",
                    "Sposta l'attenzione al torace e all'addome. Lascia che la pancia si ammorbidisca e segua il respiro con naturalezza. Senti anche le mani: il palmo, le dita, la temperatura. Se intanto parte un pensiero, lascialo passare e torna semplicemente alla sensazione fisica di questa zona.",
                ),
                (
                    "body_scan_basic_4",
                    "Scendi al bacino, alle cosce, ai polpacci e fino alle piante dei piedi. Immagina di spegnere una piccola luce di tensione in ogni muscolo che incontri. Ora percepisci il corpo intero insieme, più disteso e sostenuto dal respiro.",
                ),
            ],
        },
        {
            "id": "batch_beg_stress",
            "level": "beginner",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "stress_labeling_0",
                    "Fermiamoci un attimo. Per questi pochi minuti non devi risolvere alcun problema né decidere nulla. Concedi al sistema nervoso una tregua reale. Fai un'espirazione lunga e lenta, lasciando scendere le spalle.",
                ),
                (
                    "stress_labeling_1",
                    "Iniziamo allenando la distanza da ciò che ci distrae. Ascolta i suoni intorno a te, vicini o lontani, senza analizzarli. Quando ne noti uno, chiamalo mentalmente con una sola parola calma: suono. Poi torna subito al respiro.",
                ),
                (
                    "stress_labeling_2",
                    "Ora fai la stessa cosa con ciò che passa nella mente. Se arriva una preoccupazione, una lista di cose da fare o un po' di agitazione, non discuterci: dagli un nome semplice e neutro, come pensiero, pianificazione, oppure tensione. Dare un nome a ciò che senti riduce subito la sua presa emotiva, ed è normale doverlo ripetere più volte.",
                ),
                (
                    "stress_labeling_3",
                    "Dopo ogni etichetta, torna con calma al contatto dei piedi a terra e all'aria che esce lentamente dal naso. Qui e ora sei stabile. Chiediti senza fretta qual è l'unica cosa davvero utile da fare dopo questa pausa, e lascia da parte il resto.",
                ),
            ],
        },
        {
            "id": "batch_beg_sleep",
            "level": "beginner",
            "style": STYLE_SLEEP,
            "clips": [
                (
                    "sleep_winddown_0",
                    "La giornata è finita. Tutto quello che andava affrontato oggi è già alle spalle, e ciò che resta può aspettare tranquillamente domani. Tieni una luce tenue se ti fa sentire più a tuo agio, appoggia bene la testa e la schiena, e lascia che il corpo capisca che ora è il momento di riposare.",
                ),
                (
                    "sleep_winddown_1",
                    "Accompagna ora il respiro con un ritmo lento e regolare. Inspira morbido per quattro tempi, poi espira lento per sei tempi, seguendo il suono che scende. Allungare l'espirazione rallenta naturalmente il battito cardiaco e aiuta la mente a uscire dalla modalità di allerta.",
                ),
                (
                    "sleep_winddown_2",
                    "Senti il contatto del letto, il peso del cuscino e della coperta, e la presenza familiare e tranquilla della tua stanza. Se tieni gli occhi aperti con sguardo morbido, nota con calma un punto neutro davanti a te, la porta chiusa, la luce calda. Lascia che palpebre, spalle, bacino e gambe diventino piano piano più pesanti e distesi.",
                ),
                (
                    "sleep_winddown_3",
                    "Segui ancora qualche espirazione lenta, scendendo mentalmente da dieci verso uno, senza alcuna fretta. Se perdi il conto o senti arrivare il sonno, è un ottimo segnale: lascia pure andare il conteggio e resta semplicemente nel ritmo calmo del respiro.",
                ),
                (
                    "sleep_winddown_4",
                    "Stiamo arrivando alla fine, e la mia voce ora si fermerà dolcemente. Non ci saranno altri suoni improvvisi. Rimani ancora un momento nella quiete della tua stanza, poi quando ti senti pronto spegni la luce e lasciati accompagnare nel sonno. Buonanotte.",
                ),
            ],
        },
        # ── INTERMEDIATE (4 batch = 4 richieste) ──────────────────────────────
        {
            "id": "batch_mid_samatha",
            "level": "intermediate",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "samatha_focus_0",
                    "Allinea la postura con naturalezza e fai tre respiri pieni. Lascia andare ogni fretta di arrivare a un risultato e porta attenzione al contatto del corpo con il sostegno.",
                ),
                (
                    "samatha_focus_1",
                    "Restringi con delicatezza l'attenzione all'ingresso delle narici. Nota la temperatura dell'aria, la sua direzione e la breve pausa naturale tra inspirazione ed espirazione.",
                ),
                (
                    "samatha_focus_2",
                    "Mantieni il respiro nitido al centro mentre lasci sullo sfondo la consapevolezza dell'ambiente e della postura. Questo equilibrio tiene la mente sveglia ma tranquilla.",
                ),
                (
                    "samatha_focus_3",
                    "Cogli il primo istante in cui l'attenzione inizia a scivolare verso un pensiero e riportala dolcemente al respiro prima che diventi una storia lunga.",
                ),
            ],
        },
        {
            "id": "batch_mid_nsdr",
            "level": "intermediate",
            "style": STYLE_SLEEP,
            "clips": [
                (
                    "nsdr_recovery_0",
                    "Scegli se tenere gli occhi chiusi oppure uno sguardo morbido nella luce tenue, e fissa un'intenzione semplice: questo tempo serve solo a ricaricare il mio corpo e il mio sistema nervoso.",
                ),
                (
                    "nsdr_recovery_1",
                    "Esegui tre sospiri fisiologici con calma: un inspiro morbido dal naso, un piccolo sorso d'aria extra e una lunga espirazione rilassata dalla bocca.",
                ),
                (
                    "nsdr_recovery_2",
                    "Sfiora con attenzione leggera il lato destro del corpo: pollice, dita della mano, polso, avambraccio, spalla, fianco, gamba e piede destro.",
                ),
                (
                    "nsdr_recovery_3",
                    "Passa ora con la stessa calma al lato sinistro: mano, polso, braccio, spalla, fianco, coscia, ginocchio, polpaccio e dita del piede sinistro.",
                ),
                (
                    "nsdr_recovery_4",
                    "Senti insieme entrambi i lati del corpo appoggiati e pesanti. Osserva la quiete morbida che nasce alla fine di ogni espirazione, senza forzare nulla.",
                ),
            ],
        },
        {
            "id": "batch_mid_rain",
            "level": "intermediate",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "rain_emotions_0",
                    "Rallenta il respiro e porta alla mente una tensione leggera o moderata che senti oggi, senza ingrandirla. Restiamo sul semplice e gestibile.",
                ),
                (
                    "rain_emotions_1",
                    "Dai un nome sincero e tranquillo a ciò che è presente: questa è pressione, c'è inquietudine, oppure c'è stanchezza.",
                ),
                (
                    "rain_emotions_2",
                    "Per qualche respiro smetti di combattere contro questa sensazione. Dille mentalmente: posso restare qui insieme a te per un minuto.",
                ),
                (
                    "rain_emotions_3",
                    "Cerca dove la senti fisicamente: gola, petto o stomaco. Nota se è stretta, calda, pesante o in movimento, osservandola con curiosità tranquilla.",
                ),
                (
                    "rain_emotions_4",
                    "Ricorda che quella sensazione è un evento passeggero dentro la tua attenzione, non è chi sei. Ora lascia andare la tecnica e torna con calma al respiro e alla stanza.",
                ),
            ],
        },
        {
            "id": "batch_mid_viz",
            "level": "intermediate",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "athlete_visualization_0",
                    "Fai tre respiri regolari inspirando, restando comodo un istante ed espirando con lentezza. Questo abbassa la tensione inutile e accende la lucidità.",
                ),
                (
                    "athlete_visualization_1",
                    "Immagina l'ambiente della prova attraverso i tuoi occhi: la luce, l'appoggio dei piedi, la postura dritta e tranquilla. Senti di essere già dentro quel momento con calma.",
                ),
                (
                    "athlete_visualization_2",
                    "Segui mentalmente i primi passi chiave con ritmo regolare, respiro libero e mandibola rilassata. Nota la chiarezza con cui affronti ogni passaggio.",
                ),
                (
                    "athlete_visualization_3",
                    "Immagina un piccolo dubbio o rallentamento. Osserva come resti calmo, fai un'espirazione lenta e riprendi subito il filo con sicurezza tranquilla.",
                ),
            ],
        },
        # ── ADVANCED (3 batch = 3 richieste) ──────────────────────────────────
        {
            "id": "batch_adv_open",
            "level": "advanced",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "open_monitoring_0",
                    "Radica il bacino e allunga dolcemente la colonna verso l'alto. Inizia raccogliendo l'attenzione su alcuni respiri chiari e tranquilli.",
                ),
                (
                    "open_monitoring_1",
                    "Allarga piano il fuoco dal singolo punto del respiro a tutto lo spazio intorno a te. Lascia che l'attenzione diventi vasta e morbida come la stanza.",
                ),
                (
                    "open_monitoring_2",
                    "Un suono, una sensazione nel corpo, un pensiero: ognuno appare, dura un momento e si trasforma da solo. Non trattenere ciò che piace e non spingere via il resto.",
                ),
                (
                    "open_monitoring_3",
                    "Ogni volta che ti accorgi di aver seguito una storia mentale, nota anche la quiete limpida che ti ha permesso di accorgertene.",
                ),
            ],
        },
        {
            "id": "batch_adv_vipassana",
            "level": "advanced",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "vipassana_equanimity_0",
                    "Raccogli l'attenzione nello spazio tra il labbro superiore e le narici. Osserva semplicemente il contatto sottile dell'aria che entra ed esce.",
                ),
                (
                    "vipassana_equanimity_1",
                    "Scendi con calma dalla sommità del capo al viso, alle spalle, alle braccia, al tronco e alle gambe. Nota calore, peso, vibrazione oppure semplicità neutra.",
                ),
                (
                    "vipassana_equanimity_2",
                    "Risali ora dai piedi verso la testa con la stessa calma uniforme: nessuna fretta di cambiare ciò che incontri, solo osservazione chiara.",
                ),
                (
                    "vipassana_equanimity_3",
                    "Fermati per un minuto su una sensazione più evidente senza chiamarla subito fastidio o piacere. Osserva come cambia lentamente, respiro dopo respiro.",
                ),
            ],
        },
        {
            "id": "batch_adv_metta",
            "level": "advanced",
            "style": STYLE_DEFAULT,
            "clips": [
                (
                    "metta_advanced_0",
                    "Rallenta il respiro e porta un'attenzione semplice allo spazio attorno al petto. Non forzare nessuna emozione: coltiva soltanto un'intenzione calma.",
                ),
                (
                    "metta_advanced_1",
                    "Ripeti mentalmente con sincerità: possa io stare al sicuro e sereno. Possa io avere lucidità. Possa io trattarmi con rispetto e calma.",
                ),
                (
                    "metta_advanced_2",
                    "Richiama alla mente una persona cara e poi qualcuno incontrato di sfuggita oggi. Augura a entrambi la stessa stabilità tranquilla, senza pretese.",
                ),
                (
                    "metta_advanced_3",
                    "Se ti senti solido, pensa a una piccola frizione recente. Riconosci che anche l'altra parte vive tensioni e fatiche, e lascia ammorbidire un po' la contrazione.",
                ),
            ],
        },
    ]


def text_hash(text: str, style: str) -> str:
    return hashlib.sha256(f"{style}||{text.strip()}".encode("utf-8")).hexdigest()[:16]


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


def load_cache() -> dict[str, Any]:
    if CACHE_PATH.exists():
        try:
            return json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_cache(cache: dict[str, Any]) -> None:
    CACHE_PATH.write_text(json.dumps(cache, indent=2, ensure_ascii=False), encoding="utf-8")


def today_key() -> str:
    return dt.date.today().isoformat()


def get_daily_used(cache: dict[str, Any]) -> int:
    return int(cache.get("daily_requests", {}).get(today_key(), 0))


def inc_daily_used(cache: dict[str, Any]) -> int:
    daily = cache.setdefault("daily_requests", {})
    key = today_key()
    daily[key] = int(daily.get(key, 0)) + 1
    save_cache(cache)
    return daily[key]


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
        return json.loads(resp.read().decode("utf-8"))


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


def synthesize_batch_wav(api_key: str, voice_id: str, joined_text: str, style: str) -> bytes:
    """Esegue 1 singola chiamata Gemini 3.8 Flash TTS (strict: mai fallback Lite o Edge)."""
    last_err: Exception | None = None
    payload = {
        "model": PRIMARY_MODEL,
        "input": [
            {
                "type": "user_input",
                "content": [
                    {
                        "type": "text",
                        "text": joined_text,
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
    for attempt in range(len(RETRY_DELAYS) + 1):
        try:
            resp = rest_post_json(f"{API_BASE}/interactions", api_key, payload, timeout=HTTP_TIMEOUT_SEC)
            b64 = extract_audio_b64(resp)
            if not b64:
                raise RuntimeError(f"Nessun audio restituito (status={resp.get('status')})")
            return base64.b64decode(b64)
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")[:500]
            last_err = RuntimeError(f"HTTP {exc.code}: {err_body}")
            if is_daily_quota_error(err_body):
                raise RuntimeError(f"QUOTA_DAILY_EXHAUSTED: {last_err}") from exc
            if exc.code in (429, 500, 502, 503, 504) and attempt < len(RETRY_DELAYS):
                wait_s = RETRY_DELAYS[attempt]
                print(f" [HTTP {exc.code} retry {attempt + 1} tra {wait_s}s]", end="", flush=True)
                time.sleep(wait_s)
                continue
            raise last_err from exc
        except Exception as exc:
            last_err = exc
            if attempt < len(RETRY_DELAYS):
                wait_s = RETRY_DELAYS[attempt]
                print(f" [rete retry {attempt + 1} tra {wait_s}s]", end="", flush=True)
                time.sleep(wait_s)
                continue
            raise
    assert last_err is not None
    raise last_err


def probe_duration(ffmpeg_bin: str, audio_path: Path) -> float:
    probe = subprocess.run(
        [ffmpeg_bin, "-hide_banner", "-i", str(audio_path)],
        capture_output=True,
        text=True,
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", probe.stderr)
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def detect_silences(ffmpeg_bin: str, wav_path: Path, noise_db: str = "-38dB", min_dur: float = 0.45) -> list[tuple[float, float, float]]:
    """Restituisce lista di (start, end, dur) delle pause di silenzio."""
    res = subprocess.run(
        [
            ffmpeg_bin,
            "-hide_banner",
            "-i",
            str(wav_path),
            "-af",
            f"silencedetect=noise={noise_db}:d={min_dur:.2f}",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    )
    starts = [float(x) for x in re.findall(r"silence_start:\s*([\d.]+)", res.stderr)]
    ends_durs = re.findall(r"silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)", res.stderr)
    intervals: list[tuple[float, float, float]] = []
    for i, s in enumerate(starts):
        if i < len(ends_durs):
            e = float(ends_durs[i][0])
            d = float(ends_durs[i][1])
            # Unisce pause adiacenti separate da micro-tick < 0.35s
            if intervals and s - intervals[-1][1] < 0.35:
                ps = intervals[-1][0]
                intervals[-1] = (ps, e, e - ps)
            else:
                intervals.append((s, e, d))
    return intervals


def find_split_points_dp(
    wav_dur: float,
    silences: list[tuple[float, float, float]],
    clips: list[tuple[str, str]],
) -> list[float] | None:
    """Seleziona gli N-1 punti di taglio ottimali con fusione pause + DP."""
    n = len(clips)
    if n <= 1:
        return []
    # Ignora silenzi di testa e coda
    inner = [
        (s, e, d, (s + e) / 2.0)
        for (s, e, d) in silences
        if s > 0.6 and e < wav_dur - 0.6 and d >= 0.45
    ]
    k = n - 1
    if len(inner) < k:
        return None

    # Se ci sono esattamente k pause enormi (>= 5.0s) nettamente superiori alle altre, usale direttamente
    huge = sorted([x for x in inner if x[2] >= 5.0], key=lambda x: -x[2])
    if len(huge) >= k:
        # Se esistono esattamente k pause >= 5.0s, è un taglio inequivocabile
        if len(huge) == k:
            chosen = sorted(huge, key=lambda x: x[3])
            return [x[3] for x in chosen]
        # Altrimenti scegli le k pause enormi meglio allineate alle proporzioni testuali tramite DP
        inner = sorted(huge, key=lambda x: x[3])

    # Trova intervallo attivo parlato per proporzioni accurate
    active_start = silences[0][1] if silences and silences[0][0] < 0.25 else 0.0
    active_end = silences[-1][0] if silences and silences[-1][1] > wav_dur - 0.25 else wav_dur
    speech_span = max(1.0, active_end - active_start)

    char_lens = [max(10, len(re.sub(r"\s+", " ", txt.strip()))) for _, txt in clips]
    total_chars = sum(char_lens)
    targets: list[float] = []
    acc = 0
    for i in range(k):
        acc += char_lens[i]
        targets.append(active_start + speech_span * (acc / total_chars))

    # Costo di assegnare il silenzio m come taglio i:
    # penalizza distanza dalla posizione proporzionale e premia pause ampie (gap inter-paragrafo)
    def cost(cut_idx: int, sil_idx: int) -> float:
        _, _, d, mid = inner[sil_idx]
        pos_err = abs(mid - targets[cut_idx]) / speech_span
        dur_bonus = min(d, 3.0) * 0.14
        return pos_err * 2.2 - dur_bonus

    m_len = len(inner)
    INF = 1e9
    dp = [[INF] * m_len for _ in range(k)]
    parent = [[-1] * m_len for _ in range(k)]

    for j in range(m_len):
        dp[0][j] = cost(0, j)

    for i in range(1, k):
        for j in range(i, m_len):
            best_prev = INF
            best_p = -1
            for p in range(i - 1, j):
                if inner[j][3] - inner[p][3] < 1.2:
                    continue
                cand = dp[i - 1][p] + cost(i, j)
                if cand < best_prev:
                    best_prev = cand
                    best_p = p
            dp[i][j] = best_prev
            parent[i][j] = best_p

    best_last = min(range(k - 1, m_len), key=lambda j: dp[k - 1][j])
    if dp[k - 1][best_last] >= INF / 2:
        return None

    chosen_indices: list[int] = []
    curr = best_last
    for i in range(k - 1, -1, -1):
        chosen_indices.append(curr)
        curr = parent[i][curr]
    chosen_indices.reverse()

    cuts = [inner[idx][3] for idx in chosen_indices]
    # Sanity check sulle velocità parlate di ogni segmento (caratteri/sec)
    boundaries = [0.0, *cuts, wav_dur]
    for i in range(n):
        seg_dur = boundaries[i + 1] - boundaries[i]
        chars = len(clips[i][1])
        if seg_dur < 1.5:
            return None
        cps = chars / max(0.5, seg_dur)
        if cps < 3.0 or cps > 28.0:
            return None
    return cuts


def transcribe_word_splits(api_key: str, ffmpeg_bin: str, wav_path: Path, clips: list[tuple[str, str]]) -> list[float] | None:
    """Fallback a 0 richieste TTS: usa gemini-transcribe-1 (quota separata) per timestamp esatti."""
    print(" [fallback transcribe word-timestamps]", end="", flush=True)
    # Converte temporaneamente a MP3 leggero per upload inline veloce
    tmp_mp3 = wav_path.with_suffix(".tr.mp3")
    try:
        subprocess.run(
            [ffmpeg_bin, "-y", "-hide_banner", "-loglevel", "error", "-i", str(wav_path), "-ar", "16000", "-ac", "1", "-b:a", "48k", str(tmp_mp3)],
            check=True,
        )
        b64_mp3 = base64.b64encode(tmp_mp3.read_bytes()).decode("utf-8")
        resp = rest_post_json(
            f"{API_BASE}/interactions",
            api_key,
            {
                "model": TRANSCRIBE_MODEL,
                "input": [{"type": "audio", "data": b64_mp3, "mime_type": "audio/mp3"}],
                "generation_config": {
                    "transcription_config": {
                        "mode": {"type": "verbatim", "timestamp_granularities": ["word"]},
                        "language_codes": ["it-IT"],
                    }
                },
            },
            timeout=120,
        )
        words: list[tuple[str, float, float]] = []
        for step in resp.get("steps") or []:
            if step.get("type") != "model_output":
                continue
            for item in step.get("content") or []:
                for ann in item.get("annotations") or []:
                    if ann.get("type") == "word_info" or "start_offset" in ann:
                        text_bytes = (item.get("text") or "").encode("utf-8")
                        w = text_bytes[int(ann.get("start_index", 0)) : int(ann.get("end_index", 0))].decode("utf-8", errors="ignore").strip()
                        st = float(str(ann.get("start_offset", "0s")).rstrip("s"))
                        en = float(str(ann.get("end_offset", "0s")).rstrip("s"))
                        if w:
                            words.append((w.lower(), st, en))
        if not words:
            return None

        def clean_tok(t: str) -> str:
            return re.sub(r"[^a-zàèéìòù0-9]", "", t.lower())

        clean_words = [(clean_tok(w), st, en) for (w, st, en) in words]
        cuts: list[float] = []
        search_from = 0
        for i in range(len(clips) - 1):
            next_toks = [clean_tok(x) for x in clips[i + 1][1].split()[:3] if clean_tok(x)]
            found_idx = -1
            for idx in range(search_from + 1, len(clean_words) - 1):
                if clean_words[idx][0] == next_toks[0]:
                    if len(next_toks) < 2 or clean_words[idx + 1][0] == next_toks[1]:
                        found_idx = idx
                        break
            if found_idx == -1:
                return None
            prev_end = clean_words[found_idx - 1][2]
            next_start = clean_words[found_idx][1]
            cuts.append((prev_end + next_start) / 2.0)
            search_from = found_idx
        return cuts
    except Exception as exc:
        print(f" [transcribe err: {type(exc).__name__}]", end="", flush=True)
        return None
    finally:
        tmp_mp3.unlink(missing_ok=True)


def measure_loudness(ffmpeg_bin: str, media_path: Path, af_prefix: str = "") -> dict[str, float] | None:
    af = f"{af_prefix}," if af_prefix else ""
    af += f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA}:print_format=json"
    res = subprocess.run(
        [ffmpeg_bin, "-hide_banner", "-i", str(media_path), "-af", af, "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    m = re.search(r"\{\s*\"input_i\".*?\}", res.stderr, flags=re.S)
    if not m:
        return None
    try:
        raw = json.loads(m.group(0))
        vals = {
            "i": float(raw["input_i"]),
            "tp": float(raw["input_tp"]),
            "lra": float(raw["input_lra"]),
            "thresh": float(raw["input_thresh"]),
            "offset": float(raw["target_offset"]),
        }
        if not all(math.isfinite(v) for v in vals.values()):
            return None
        return vals
    except Exception:
        return None


def master_segment_to_mp3(
    ffmpeg_bin: str,
    src_wav: Path,
    start_sec: float,
    end_sec: float,
    out_mp3: Path,
) -> float:
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    tmp_seg = out_mp3.with_suffix(".seg.wav")
    tmp_mp3 = out_mp3.with_suffix(".tmp.mp3")
    try:
        # Taglio + rimozione silenzi eccessivi (inclusi eventuali gap lunghi residui)
        dur = max(0.5, end_sec - start_sec)
        trim_filter = (
            "silenceremove=start_periods=1:start_duration=0.04:start_threshold=-42dB,"
            "areverse,"
            "silenceremove=start_periods=1:start_duration=0.04:start_threshold=-42dB,"
            "areverse,"
            "adelay=100|100,"
            "apad=pad_dur=0.18"
        )
        subprocess.run(
            [
                ffmpeg_bin,
                "-y",
                "-hide_banner",
                "-loglevel",
                "error",
                "-ss",
                f"{start_sec:.3f}",
                "-t",
                f"{dur:.3f}",
                "-i",
                str(src_wav),
                "-af",
                trim_filter,
                "-ar",
                "24000",
                "-ac",
                "1",
                str(tmp_seg),
            ],
            check=True,
        )

        # EQ morbido da studio + leggera compressione per voce costante e vicina ma mai aspra
        tone_chain = (
            "highpass=f=75,"
            "equalizer=f=185:width_type=o:width=1.2:g=1.4,"
            "equalizer=f=6200:width_type=o:width=1.4:g=-2.0,"
            "acompressor=threshold=-22dB:ratio=2.2:attack=25:release=180"
        )
        stats = measure_loudness(ffmpeg_bin, tmp_seg, af_prefix=tone_chain)
        if stats:
            ln = (
                f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA}:"
                f"measured_I={stats['i']:.2f}:measured_LRA={stats['lra']:.2f}:"
                f"measured_TP={stats['tp']:.2f}:measured_thresh={stats['thresh']:.2f}:"
                f"offset={stats['offset']:.2f}:linear=true"
            )
        else:
            ln = f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA}"

        final_af = f"{tone_chain},{ln},afade=t=in:st=0:d=0.12,areverse,afade=t=in:st=0:d=0.25,areverse"
        subprocess.run(
            [
                ffmpeg_bin,
                "-y",
                "-hide_banner",
                "-loglevel",
                "error",
                "-i",
                str(tmp_seg),
                "-af",
                final_af,
                "-ar",
                "24000",
                "-ac",
                "1",
                "-c:a",
                "libmp3lame",
                "-b:a",
                "64k",
                str(tmp_mp3),
            ],
            check=True,
        )
        if tmp_mp3.stat().st_size < 2500:
            raise RuntimeError(f"MP3 troppo piccolo: {out_mp3.name} ({tmp_mp3.stat().st_size}B)")
        tmp_mp3.replace(out_mp3)
        return probe_duration(ffmpeg_bin, out_mp3)
    finally:
        tmp_seg.unlink(missing_ok=True)
        tmp_mp3.unlink(missing_ok=True)


def run_audit(ffmpeg_bin: str, voice_key: str) -> int:
    out_dir = OUT_ROOT / voice_key
    cache = load_cache()
    clip_engines = cache.get("clip_engines", {}).get(voice_key, {})
    clip_hashes = cache.get("clip_hashes", {}).get(voice_key, {})
    batches = build_batches()

    expected: list[tuple[str, str, str]] = []
    for cid in PRESERVED_GEMINI_CLIPS:
        expected.append(("preserved", cid, ""))
    for b in batches:
        for cid, txt in b["clips"]:
            expected.append((b["level"], cid, text_hash(txt, b["style"])))

    print(f"\n=== AUDIT VOCE: {voice_key} ({out_dir}) ===")
    print(f"Richieste Gemini usate oggi ({today_key()}): {get_daily_used(cache)}")
    print(f"{'LEVEL':<13} {'CLIP':<26} {'ENGINE':<16} {'DUR':>6} {'LUFS':>7} {'TP':>6}  STATUS")
    print("-" * 88)

    ok_gemini = 0
    pending = 0
    warn_loud = 0

    for level, cid, h in expected:
        mp3 = out_dir / f"{cid}.mp3"
        eng = clip_engines.get(cid, "missing")
        if not mp3.exists():
            print(f"{level:<13} {cid:<26} {eng:<16} {'—':>6} {'—':>7} {'—':>6}  MISSING")
            pending += 1
            continue
        dur = probe_duration(ffmpeg_bin, mp3)
        stats = measure_loudness(ffmpeg_bin, mp3)
        lufs_s = f"{stats['i']:>6.1f}" if stats else "   n/a"
        tp_s = f"{stats['tp']:>5.1f}" if stats else "  n/a"
        is_current_hash = (level == "preserved") or (clip_hashes.get(cid) == h)
        is_gemini = eng == "gemini-3.8-tts"
        status = "OK"
        if not is_gemini:
            status = "PENDING_GEMINI"
            pending += 1
        elif not is_current_hash:
            status = "OUTDATED_TEXT"
            pending += 1
        else:
            ok_gemini += 1
            if level != "preserved" and stats and (abs(stats["i"] - TARGET_LUFS) > 1.8 or stats["tp"] > -1.0):
                status = "WARN_LOUDNESS"
                warn_loud += 1
        print(f"{level:<13} {cid:<26} {eng:<16} {dur:>5.1f}s {lufs_s} {tp_s}  {status}")

    print("-" * 88)
    print(f"Totale clip attese: {len(expected)} | Gemini aggiornate: {ok_gemini} | Da generare/aggiornare: {pending} | Warning loudness: {warn_loud}")
    return 0


def run_generate(
    api_key: str | None,
    ffmpeg_bin: str,
    voice_key: str,
    levels: set[str],
    max_requests: int,
    force: bool,
) -> int:
    if voice_key != "aura":
        raise RuntimeError("Regola attiva: generare solo la voce femminile unica 'aura' finché tutti e 3 i livelli non sono completi.")

    out_dir = OUT_ROOT / voice_key
    out_dir.mkdir(parents=True, exist_ok=True)
    BATCH_CACHE_DIR.mkdir(parents=True, exist_ok=True)

    cache = load_cache()
    voice_id = str(cache.get("aura", {}).get("id") or AURA_DEFAULT_VOICE_ID).strip()
    clip_engines = cache.setdefault("clip_engines", {}).setdefault(voice_key, {})
    clip_hashes = cache.setdefault("clip_hashes", {}).setdefault(voice_key, {})

    batches = [b for b in build_batches() if b["level"] in levels]
    if not batches:
        raise RuntimeError(f"Nessun batch per i livelli: {sorted(levels)}")

    print(f"Voce: aura ({voice_id}) | Modello: {PRIMARY_MODEL} | Livelli: {sorted(levels)}")
    print(f"Richieste Gemini già usate oggi ({today_key()}): {get_daily_used(cache)} / max {max_requests}")

    made_requests = 0
    for b in batches:
        bid = b["id"]
        clips: list[tuple[str, str]] = b["clips"]
        style: str = b["style"]

        # Salta il batch se tutte le clip esistono già come gemini-3.8-tts con hash identico
        all_done = all(
            (out_dir / f"{cid}.mp3").exists()
            and clip_engines.get(cid) == "gemini-3.8-tts"
            and clip_hashes.get(cid) == text_hash(txt, style)
            for cid, txt in clips
        )
        if all_done and not force:
            print(f"[SKIP] {bid} ({len(clips)} clip già in cache Gemini approvata)", flush=True)
            continue

        joined_text = BATCH_SEPARATOR.join(txt.strip() for _, txt in clips)
        batch_sig = text_hash(joined_text, style)
        raw_wav_path = BATCH_CACHE_DIR / f"{bid}_{batch_sig}.wav"

        if raw_wav_path.exists() and raw_wav_path.stat().st_size > 10_000 and not force:
            print(f"[CACHE WAV] {bid} — riuso WAV locale (0 richieste Gemini)", end="", flush=True)
            wav_bytes = raw_wav_path.read_bytes()
        else:
            used_today = get_daily_used(cache)
            if used_today >= max_requests:
                print(f"\n[STOP LIMITE] Raggiunto limite sicurezza {used_today}/{max_requests} richieste oggi. Riprova domani per {bid}.", flush=True)
                break
            if not api_key:
                raise RuntimeError("GEMINI_API_KEY mancante.")
            print(f"[GEMINI #{used_today + 1}/{max_requests}] {bid} ({len(clips)} frasi)...", end="", flush=True)
            try:
                wav_bytes = synthesize_batch_wav(api_key, voice_id, joined_text, style)
            except RuntimeError as exc:
                if "QUOTA_DAILY_EXHAUSTED" in str(exc):
                    print(f"\n[QUOTA ESAURITA] Limite giornaliero Gemini raggiunto prima di {bid}: {exc}", flush=True)
                    break
                raise
            raw_wav_path.write_bytes(wav_bytes)
            inc_daily_used(cache)
            made_requests += 1
            print(f" WAV {len(wav_bytes) / 1024:.0f} KB", end="", flush=True)

        wav_dur = probe_duration(ffmpeg_bin, raw_wav_path)
        silences = detect_silences(ffmpeg_bin, raw_wav_path, noise_db="-38dB", min_dur=0.45)
        cuts = find_split_points_dp(wav_dur, silences, clips)
        if cuts is None:
            silences_soft = detect_silences(ffmpeg_bin, raw_wav_path, noise_db="-34dB", min_dur=0.32)
            cuts = find_split_points_dp(wav_dur, silences_soft, clips)
        if cuts is None and api_key:
            cuts = transcribe_word_splits(api_key, ffmpeg_bin, raw_wav_path, clips)
        if cuts is None:
            raise RuntimeError(
                f"Impossibile dividere in sicurezza {bid} ({len(clips)} frasi, {wav_dur:.1f}s). "
                f"WAV raw salvato in {raw_wav_path} (nessuna richiesta TTS persa!)."
            )

        boundaries = [0.0, *cuts, wav_dur]
        print(f" -> split {len(clips)} clip ({wav_dur:.1f}s)", flush=True)
        for i, (cid, txt) in enumerate(clips):
            out_mp3 = out_dir / f"{cid}.mp3"
            dur = master_segment_to_mp3(ffmpeg_bin, raw_wav_path, boundaries[i], boundaries[i + 1], out_mp3)
            clip_engines[cid] = "gemini-3.8-tts"
            clip_hashes[cid] = text_hash(txt, style)
            print(f"   ✓ {cid}.mp3 ({dur:.2f}s, {out_mp3.stat().st_size / 1024:.1f} KB)", flush=True)
        save_cache(cache)

        # Mantiene prep_intro.mp3 sincronizzata con prep_eyes_open.mp3 (retrocompatibilità)
        prep_open = out_dir / "prep_eyes_open.mp3"
        if prep_open.exists():
            shutil.copy2(prep_open, out_dir / "prep_intro.mp3")
            clip_engines["prep_intro"] = "gemini-3.8-tts"
            save_cache(cache)

        if made_requests > 0:
            time.sleep(INTER_BATCH_SLEEP)

    print(
        f"\n[RIEPILOGO] Nuove chiamate Gemini TTS effettuate ora: {made_requests} | "
        f"Totale oggi ({today_key()}): {get_daily_used(cache)}/{max_requests}",
        flush=True,
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--voice", choices=["aura"], default="aura")
    parser.add_argument("--engine", choices=["gemini"], default="gemini")
    parser.add_argument("--level", default="shared,beginner", help="Lista separata da virgola: shared,beginner,intermediate,advanced")
    parser.add_argument("--max-requests", type=int, default=10, help="Limite massimo richieste Gemini TTS oggi")
    parser.add_argument("--force", action="store_true", help="Rigenera anche batch già approvati")
    parser.add_argument("--audit", action="store_true", help="Verifica qualità, durata e loudness di tutte le clip Aura")
    args = parser.parse_args()

    ffmpeg_bin = resolve_ffmpeg()
    if args.audit:
        return run_audit(ffmpeg_bin, args.voice)

    api_key = resolve_api_key()
    levels = {s.strip().lower() for s in args.level.split(",") if s.strip()}
    return run_generate(
        api_key=api_key,
        ffmpeg_bin=ffmpeg_bin,
        voice_key=args.voice,
        levels=levels,
        max_requests=args.max_requests,
        force=args.force,
    )


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        print(f"ERRORE: {type(e).__name__}: {e}", file=sys.stderr, flush=True)
        sys.exit(1)
