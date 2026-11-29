#!/usr/bin/env python3
"""Generate Danish TTS clips for the negative-number-line lesson.

Engine: edge-tts da-DK-ChristelNeural (the site's professional teacher
voice, already used for angles and plus-penalhus). If Christel is
completely unavailable, the script can be run with VOICE=da-DK-JeppeNeural.
There is no Piper fallback.

Clips are loudness-normalized and encoded as 96 kbit/s MP3.
"""
from __future__ import annotations

import asyncio
import json
import os
import subprocess
import sys
from pathlib import Path

import certifi
if os.environ.get("CODEX_PROXY_CERT"):
    certifi.where = lambda: os.environ["CODEX_PROXY_CERT"]

import edge_tts

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets" / "negative-tal"
VOICE = os.environ.get("VOICE", "da-DK-ChristelNeural")
RATE = os.environ.get("TTS_RATE", "-5%")
PROGRESS = OUTPUT / ".generation-progress.json"

ONES = {
    1: "et", 2: "to", 3: "tre", 4: "fire", 5: "fem",
    6: "seks", 7: "syv", 8: "otte", 9: "ni",
}
# "en gange" is the natural reading in multiplication tables.
GANGES_ONE = "en"
TEENS = {
    10: "ti", 11: "elleve", 12: "tolv", 13: "tretten", 14: "fjorten",
    15: "femten", 16: "seksten", 17: "sytten", 18: "atten", 19: "nitten",
}
TENS = {
    20: "tyve", 30: "tredive", 40: "fyrre", 50: "halvtreds",
    60: "tres", 70: "halvfjerds", 80: "firs", 90: "halvfems",
}


def danish_number(n: int) -> str:
    if n < 0:
        return "minus " + danish_number(-n)
    if n == 0:
        return "nul"
    if n < 10:
        return ONES[n]
    if n < 20:
        return TEENS[n]
    if n < 100:
        tens, ones = divmod(n, 10)
        if ones == 0:
            return TENS[n]
        unit = "en" if ones == 1 else ONES[ones]
        return unit + "og" + TENS[tens * 10]
    if n == 100:
        return "hundrede"
    if n < 200:
        return "hundrede og " + danish_number(n - 100)
    if n < 1000:
        hundreds, rest = divmod(n, 100)
        head = ONES[hundreds] + " hundrede"
        if rest == 0:
            return head
        return head + " og " + danish_number(rest)
    return str(n)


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
    ("positive-eksempel", "Start med de positive tal. Hvad er to gange plus tre?"),
    ("positive-dobbelt", "Start med de positive tal. Hvad er to gange tre?"),
    ("eksempel", "To gange tre er seks."),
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
        items.append((gange / f"{n}.mp3", danish_number(n)))
    for n in GANGES:
        word = GANGES_ONE if n == 1 else danish_number(n)
        items.append((gange / f"{n}-gange.mp3", f"{word} gange"))
    for n in ERS:
        items.append((gange / f"{n}-er.mp3", f"{danish_number(n)} er"))
    return items


def encode(raw: Path, final: Path) -> None:
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error", "-i", str(raw),
            "-af", "loudnorm=I=-16:TP=-1.5:LRA=7,alimiter=limit=0.95",
            "-codec:a", "libmp3lame", "-b:a", "96k", str(final),
        ],
        check=True,
    )
    raw.unlink(missing_ok=True)


def load_progress() -> set[str]:
    if not PROGRESS.exists():
        return set()
    try:
        return set(json.loads(PROGRESS.read_text()))
    except Exception:
        return set()


def save_progress(done: set[str]) -> None:
    PROGRESS.write_text(json.dumps(sorted(done), indent=0))


async def synthesize(text: str, raw: Path) -> None:
    last = None
    # edge-tts 7.4.1 retries ConnectionClosedBeforeAudio internally.
    # Use a longer delay so Danish voices can recover between attempts.
    outer_waits = [5]
    for attempt, wait in enumerate(outer_waits):
        try:
            raw.unlink(missing_ok=True)
            comm = edge_tts.Communicate(
                text, VOICE, rate=RATE, max_retries=2, retry_delay=5
            )
            await comm.save(str(raw))
            if raw.exists() and raw.stat().st_size > 500:
                return
            last = RuntimeError(f"empty audio for {text!r}")
        except Exception as exc:
            extra = ""
            if getattr(exc, "close_code", None) is not None:
                extra = f" close_code={exc.close_code}"
            last = exc
            print(
                f"  retry {attempt + 1}/{len(outer_waits)} {type(exc).__name__}{extra}"
                f" for {text!r}; sleep {wait}s",
                flush=True,
            )
        await asyncio.sleep(wait)
    raise last


async def voice_available(voice: str) -> bool:
    raw = Path("/tmp") / f"nl-voice-probe-{voice}.mp3"
    raw.unlink(missing_ok=True)
    try:
        await edge_tts.Communicate("Hvor starter du?", voice, rate=RATE).save(str(raw))
        return raw.exists() and raw.stat().st_size > 500
    except Exception as exc:
        print(f"{voice} unavailable: {type(exc).__name__}: {exc}", flush=True)
        return False


async def create(final: Path, text: str) -> None:
    final.parent.mkdir(parents=True, exist_ok=True)
    raw = final.parent / f".{final.stem}-raw.mp3"
    await synthesize(text, raw)
    encode(raw, final)


async def main() -> None:
    global VOICE
    items = jobs()
    print(f"planned {len(items)} clips", flush=True)

    if not await voice_available(VOICE):
        if VOICE == "da-DK-ChristelNeural":
            print("Christel failed the probe; trying da-DK-JeppeNeural", flush=True)
            if await voice_available("da-DK-JeppeNeural"):
                VOICE = "da-DK-JeppeNeural"
            else:
                print("Both da-DK-ChristelNeural and da-DK-JeppeNeural failed. Stopping.", file=sys.stderr)
                sys.exit(2)
        else:
            print(f"{VOICE} failed the probe. Stopping.", file=sys.stderr)
            sys.exit(2)

    print(f"generating {len(items)} clips with {VOICE} rate={RATE}", flush=True)
    done = load_progress()
    pending = []
    for final, text in items:
        rel = str(final.relative_to(ROOT))
        if rel in done and final.exists() and final.stat().st_size > 1000:
            print("skip", rel, flush=True)
        else:
            pending.append((final, text))
    # Prefer short, previously-untried number clips before longer leftover phrases.
    pending.sort(key=lambda item: (len(item[1]), item[0].name))

    # Fail fast during a burst, then wait and retry the leftovers in waves.
    for wave in range(1, 9):
        if not pending:
            break
        print(f"wave {wave}: {len(pending)} pending, {len(done)} done", flush=True)
        still: list[tuple[Path, str]] = []
        streak = 0
        for i, (final, text) in enumerate(pending):
            rel = str(final.relative_to(ROOT))
            try:
                await create(final, text)
                done.add(rel)
                save_progress(done)
                print("ok", rel, "total", len(done), flush=True)
                streak = 0
                await asyncio.sleep(8)
            except Exception as exc:
                code = getattr(exc, "close_code", None)
                print("FAIL", final.name, type(exc).__name__, f"close_code={code}", flush=True)
                still.append((final, text))
                streak += 1
                # Abort the wave early during a rate-limit burst; retry after cooling.
                if streak >= 3:
                    leftover = pending[i + 1:]
                    print(f"circuit open after 3 failures; deferring {len(leftover)} more (trying those first next wave)", flush=True)
                    # Untried clips first next wave, recent failures last.
                    still = leftover + still
                    break
                await asyncio.sleep(6)
        pending = still
        if pending:
            pause = 90 * wave
            print(f"{len(pending)} left after wave {wave}; cooling {pause}s", flush=True)
            await asyncio.sleep(pause)

    if pending:
        print("gave up on", [p.name for p, _ in pending], file=sys.stderr)
        sys.exit(1)

    if PROGRESS.exists():
        PROGRESS.unlink()
    print("done", len(items), "with", VOICE, "rate=" + RATE)


if __name__ == "__main__":
    asyncio.run(main())
