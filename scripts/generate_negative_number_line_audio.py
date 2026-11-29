#!/usr/bin/env python3
"""Generate Danish TTS clips for the negative-number-line lesson.

Preferred engine: edge-tts da-DK-ChristelNeural (the site's professional
teacher voice, already used for angles and plus-penalhus). If Microsoft's
Danish voices return no audio, fall back to the free local neural voice
Piper da_DK-talesyntese-medium (22.05 kHz, NST/Språkbanken, CC0).

All clips are loudness-normalized and encoded as 96 kbit/s MP3, matching
the other lesson-audio scripts.
"""
import asyncio
import os
import subprocess
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets" / "negative-tal"
PIPER_MODEL = Path(os.environ.get(
    "PIPER_DA_MODEL",
    "/tmp/piper/voices/da_DK-talesyntese-medium.onnx",
))
CHRISTEL = "da-DK-ChristelNeural"
CHRISTEL_RATE = "-5%"
PIPER_LENGTH = 1.1  # slightly slower, clearer teaching pace

PHRASES = [
    ("start", "Hvor starter du?"),
    ("flot", "Flot!"),
    ("landing", "Hvor lander du?"),
    ("landing-igen", "Hvor lander du nu?"),
    ("minus", "Minus betyder, at retningen vender."),
    ("plus", "Plus betyder: Gå til højre."),
    ("igen", "Endnu et minus vender retningen igen!"),
]

GANGE_PHRASES = [
    ("positive-start", "Start med de positive tal. Hvad er"),
    ("positive-eksempel", "Start med de positive tal. Hvad er 2 gange plus 3?"),
    ("positive-dobbelt", "Start med de positive tal. Hvad er 2 gange 3?"),
    ("eksempel", "2 gange 3 er 6."),
    ("vending", "Minus vender retningen."),
    ("vend-igen", "Endnu et minus vender retningen endnu en gang!"),
    ("plus", "plus"),
    ("minus", "minus"),
    ("vektor", "Se på vektoren."),
]

PLAIN = [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18,
    20, 21, 22, 24, 25, 26, 27, 28, 30, 32, 33, 35, 36, 39,
    40, 42, 44, 45, 48, 49, 50, 52, 54, 55, 56, 60, 63, 64, 65, 66,
    70, 72, 75, 77, 78, 80, 81, 84, 88, 90, 91, 96, 98, 99,
    100, 104, 105, 108, 110, 112, 117, 120, 121, 126, 130, 132, 135,
    140, 143, 144, 150, 154, 156, 165, 168, 169, 180, 182, 195, 196,
    210, 225,
]
GANGES = list(range(1, 16))
ERS = list(range(1, 16))


def jobs():
    items = []
    for stem, text in PHRASES:
        items.append((OUTPUT / f"{stem}.mp3", text))
    gange = OUTPUT / "gange"
    for stem, text in GANGE_PHRASES:
        items.append((gange / f"{stem}.mp3", text))
    for n in PLAIN:
        items.append((gange / f"{n}.mp3", str(n)))
    for n in GANGES:
        items.append((gange / f"{n}-gange.mp3", f"{n} gange"))
    for n in ERS:
        items.append((gange / f"{n}-er.mp3", f"{n} er"))
    return items


def encode(wav: Path, final: Path) -> None:
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error", "-i", str(wav),
            "-af", "loudnorm=I=-16:TP=-1.5:LRA=7,alimiter=limit=0.95",
            "-codec:a", "libmp3lame", "-b:a", "96k", str(final),
        ],
        check=True,
    )
    wav.unlink(missing_ok=True)


async def christel_available() -> bool:
    try:
        import edge_tts
    except ImportError:
        return False
    raw = Path("/tmp/nl-christel-probe.mp3")
    raw.unlink(missing_ok=True)
    try:
        await edge_tts.Communicate("Flot!", CHRISTEL, rate=CHRISTEL_RATE).save(str(raw))
        return raw.exists() and raw.stat().st_size > 500
    except Exception as exc:
        print("Christel unavailable:", type(exc).__name__, exc, flush=True)
        return False


def is_fresh(final: Path) -> bool:
    if not final.exists() or final.stat().st_size < 1000:
        return False
    try:
        out = subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=bit_rate",
             "-of", "default=noprint_wrappers=1:nokey=1", str(final)],
            text=True,
        ).strip()
        return int(out) >= 80000
    except Exception:
        return False


async def synth_christel(text: str, raw: Path) -> None:
    import edge_tts
    last = None
    for attempt in range(20):
        try:
            raw.unlink(missing_ok=True)
            await edge_tts.Communicate(text, CHRISTEL, rate=CHRISTEL_RATE).save(str(raw))
            if raw.exists() and raw.stat().st_size > 500:
                return
            last = RuntimeError(f"empty audio for {text!r}")
        except Exception as exc:
            last = exc
            print(f"  retry {attempt+1}/20 {type(exc).__name__} for {text!r}", flush=True)
        await asyncio.sleep(min(60, 4 * (attempt + 1)))
    raise last


def synth_piper(text: str, wav: Path, voice) -> None:
    from piper import SynthesisConfig
    cfg = SynthesisConfig(length_scale=PIPER_LENGTH)
    wav.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(wav), "wb") as f:
        voice.synthesize_wav(text, f, syn_config=cfg)


async def main() -> None:
    items = jobs()
    force = os.environ.get("FORCE_ENGINE", "").lower()
    if force == "piper":
        use_christel = False
    elif force == "christel":
        use_christel = True
    else:
        use_christel = await christel_available()
    engine = f"edge-tts {CHRISTEL} rate={CHRISTEL_RATE}" if use_christel else f"piper {PIPER_MODEL.name} length={PIPER_LENGTH}"
    print(f"generating {len(items)} clips with {engine}", flush=True)

    piper_voice = None
    if not use_christel:
        from piper import PiperVoice
        if not PIPER_MODEL.exists():
            sys.exit(f"missing Piper model: {PIPER_MODEL}")
        piper_voice = PiperVoice.load(str(PIPER_MODEL))

    for final, text in items:
        final.parent.mkdir(parents=True, exist_ok=True)
        if is_fresh(final) and os.environ.get("FORCE_ENGINE", "").lower() != "piper":
            print("skip", final.relative_to(ROOT), flush=True)
            continue
        if use_christel:
            raw = final.parent / f".{final.stem}-raw.mp3"
            await synth_christel(text, raw)
            # edge-tts already writes mp3; re-encode for loudnorm/96k
            wav = final.parent / f".{final.stem}-raw.wav"
            subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), str(wav)],
                check=True,
            )
            raw.unlink(missing_ok=True)
            encode(wav, final)
        else:
            wav = final.parent / f".{final.stem}-raw.wav"
            synth_piper(text, wav, piper_voice)
            encode(wav, final)
        print("ok", final.relative_to(ROOT), flush=True)

    Path(ROOT / "scripts" / ".negative-tal-voice-engine").write_text(engine + "\n")
    print("done", len(items), "with", engine)


if __name__ == "__main__":
    asyncio.run(main())
