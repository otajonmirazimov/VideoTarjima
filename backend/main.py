import asyncio
import json
import os
import re
import subprocess
import uuid
from pathlib import Path

import edge_tts
import ffmpeg
import yt_dlp
from dotenv import load_dotenv
from google import genai
from google.genai import types
from fastapi import BackgroundTasks, FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydub import AudioSegment

load_dotenv()

app = FastAPI(title="UzDub API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

WORK_DIR = Path("work")
WORK_DIR.mkdir(exist_ok=True)
jobs: dict = {}

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
COLAB_API_URL  = os.getenv("COLAB_API_URL", "")
TTS_CONCURRENCY = 10


# ─────────────────────────────────────────────
# VIDEO / SUBTITLE YUKLASH
# ─────────────────────────────────────────────

def yt_download_video(url: str, out_path: Path, update_fn):
    def hook(d):
        if d["status"] == "downloading":
            try:
                pct = float(d.get("_percent_str","0%").strip().replace("%",""))
                update_fn(f"Video yuklanmoqda: {pct:.0f}%", 5 + int(pct * 0.08))
            except Exception:
                pass
        elif d["status"] == "finished":
            update_fn("Video birlashtirimoqda...", 14)

    opts = {
        "format": "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best",
        "outtmpl": str(out_path), "merge_output_format": "mp4",
        "nocheckcertificate": True, "quiet": False, "no_warnings": False,
        "default_search": "auto", "source_address": "0.0.0.0",
        "progress_hooks": [hook],
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        ydl.download([url])


def yt_download_subtitle(url: str, lang: str, job_dir: Path, update_fn) -> str:
    update_fn(f"Subtitle yuklanmoqda ({lang})...", 2)
    opts = {
        "skip_download": True, "writesubtitles": True,
        "writeautomaticsub": True, "subtitleslangs": [lang],
        "subtitlesformat": "srt",
        "outtmpl": str(job_dir / "%(title)s.%(ext)s"), "quiet": False,
    }
    with yt_dlp.YoutubeDL(opts) as ydl:
        ydl.download([url])
    for f in sorted(job_dir.glob("*.srt")):
        c = f.read_text(encoding="utf-8", errors="replace")
        if c.strip():
            return c
    raise FileNotFoundError(f"'{lang}' tilida subtitle topilmadi.")


def yt_get_info(url: str) -> dict:
    """Video sarlavha va tavsifini olish"""
    opts = {"skip_download": True, "quiet": True}
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
            return {
                "title":       info.get("title", ""),
                "description": info.get("description", ""),
                "url":         url,
            }
    except Exception:
        return {"title": "", "description": "", "url": url}


# ─────────────────────────────────────────────
# SRT PARSE + GAPLARNI BIRLASHTIRISH
# ─────────────────────────────────────────────

def parse_srt(content: str) -> list:
    segments = []
    for block in re.split(r"\n\s*\n", content.strip()):
        lines = block.strip().splitlines()
        time_line, text_lines = None, []
        for i, line in enumerate(lines):
            if "-->" in line:
                time_line = line
                text_lines = lines[i+1:]
                break
        if not time_line:
            continue
        m = re.search(
            r"(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)", time_line
        )
        if not m:
            continue
        h1,m1,s1,ms1 = int(m[1]),int(m[2]),int(m[3]),int(m[4])
        h2,m2,s2,ms2 = int(m[5]),int(m[6]),int(m[7]),int(m[8])
        start_ms = (h1*3600+m1*60+s1)*1000+ms1
        end_ms   = (h2*3600+m2*60+s2)*1000+ms2
        text = re.sub(r"\s+"," ", re.sub(r"<[^>]+>|\[.*?\]","", " ".join(text_lines))).strip()
        if text and end_ms > start_ms:
            segments.append({"start_ms": start_ms, "end_ms": end_ms, "text": text})
    return segments


def merge_into_sentences(segments: list) -> list:
    merged, current_text, start_ms, end_ms, gathering = [], "", 0, 0, False
    for seg in segments:
        text = seg["text"].strip()
        if not gathering:
            start_ms = seg["start_ms"]
            current_text = text
            gathering = True
        else:
            current_text += " " + text
        end_ms = seg["end_ms"]
        if re.search(r"[.?!]$", text):
            merged.append({"start_ms": start_ms, "end_ms": end_ms, "text": current_text})
            current_text = ""
            gathering = False
    if gathering and current_text.strip():
        merged.append({"start_ms": start_ms, "end_ms": end_ms, "text": current_text})
    print(f"  Birlashtirish: {len(segments)} → {len(merged)} gap", flush=True)
    return merged


# ─────────────────────────────────────────────
# GEMINI — SYSTEM_INSTRUCTION
# ─────────────────────────────────────────────

SYSTEM_INSTRUCTION = """Sen yuqori darajadagi sinxron tarjimon va professional dublyaj rejissyorisan. Sening yagona vazifang — berilgan matnni faqat o'zbek tiliga tabiiy, silliq va dublyajga tayyor shaklda o'girish.

QATIY VA BUZILMAS QOIDALAR:
1. 100% Sof O'zbek Tili — birorta chet tilidagi so'z qolmasin.
2. Xronometrajga Moslik — tarjima asl matn uzunligiga teng bo'lsin.
3. Tabiiy Nutq Oqimi — haqiqiy inson nutqidek jaranglasin.
4. Hech Qanday Izoh Yo'q — faqat tayyor dublyaj matnini qaytar."""


async def translate_with_gemini(segments: list, api_key: str, model: str, update_fn) -> list:
    client = genai.Client(api_key=api_key)
    total = len(segments)
    for batch_start in range(0, total, 80):
        batch = segments[batch_start:batch_start+80]
        batch_end = batch_start + len(batch)
        update_fn(f"Tarjima: {batch_start+1}–{batch_end}/{total}", 20 + int(25*batch_start/total))
        numbered = "\n".join(f"{i+1}. {seg['text']}" for i, seg in enumerate(batch))
        try:
            resp = client.models.generate_content(
                model=model,
                contents=f"Quyidagi raqamlangan jumlalarni dublyaj standarti bo'yicha tarjima qiling:\n\n{numbered}",
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_INSTRUCTION,
                    temperature=0.3,
                ),
            )
            tr_map = {}
            for line in resp.text.strip().splitlines():
                mx = re.match(r"^(\d+)\.\s*(.+)$", line.strip())
                if mx:
                    tr_map[int(mx[1])-1] = mx[2].strip()
            for i, seg in enumerate(batch):
                seg["translated"] = tr_map.get(i, seg["text"])
        except Exception as e:
            print(f"  Gemini xato: {e}", flush=True)
            for seg in batch:
                if "translated" not in seg:
                    seg["translated"] = seg["text"]
        if batch_end < total:
            await asyncio.sleep(0.5)
    return segments


async def translate_description(description: str, api_key: str, model: str) -> str:
    """
    YouTube tavsifini tarjima qilish.
    Havolalar (http...) tarjima qilinmaydi — o'z joyida qoladi.
    """
    if not description or not description.strip():
        return ""

    client = genai.Client(api_key=api_key)

    # Havolalarni placeholder bilan almashtirish
    url_pattern = r'(https?://\S+)'
    urls = re.findall(url_pattern, description)
    masked = description
    for i, url in enumerate(urls):
        masked = masked.replace(url, f"[[URL_{i}]]", 1)

    prompt = f"""Quyidagi YouTube video tavsifini o'zbek tiliga tarjima qil.
[[URL_N]] ko'rinishidagi belgilarni O'ZGARTIRMA — ularni aynan shu ko'rinishda qoldir.
Faqat tarjimani qaytar, izoh berma.

{masked}"""

    try:
        resp = client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(temperature=0.2),
        )
        result = resp.text.strip()
        # Placeholderlarni original havolalar bilan qaytarish
        for i, url in enumerate(urls):
            result = result.replace(f"[[URL_{i}]]", url)
        return result
    except Exception as e:
        print(f"  Tavsif tarjima xato: {e}", flush=True)
        return description


# ─────────────────────────────────────────────
# PARALLEL TTS
# ─────────────────────────────────────────────

async def generate_single_tts(sem: asyncio.Semaphore, text: str, path: Path):
    async with sem:
        for attempt in range(3):
            try:
                comm = edge_tts.Communicate(text=text, voice="uz-UZ-SardorNeural", rate="+10%")
                await comm.save(str(path))
                return
            except Exception as e:
                if attempt < 2:
                    await asyncio.sleep(2 + attempt)
                else:
                    print(f"  TTS xato [{path.name}]: {e}", flush=True)


async def generate_all_tts_parallel(segments: list, tts_dir: Path, update_fn) -> None:
    tts_dir.mkdir(exist_ok=True)
    total = len(segments)
    sem = asyncio.Semaphore(TTS_CONCURRENCY)
    update_fn(f"TTS parallel ({total} gap)...", 52)
    tasks = [
        generate_single_tts(sem, seg.get("translated", seg["text"]), tts_dir/f"seg_{i:05d}.mp3")
        if seg.get("translated", seg["text"]).strip() else asyncio.sleep(0)
        for i, seg in enumerate(segments)
    ]
    completed = 0
    for coro in asyncio.as_completed(tasks):
        await coro
        completed += 1
        if completed % 10 == 0 or completed == total:
            update_fn(f"Ovoz: {completed}/{total}", 52 + int(25*completed/total))
    print(f"✅ {total} TTS yakunlandi!", flush=True)


# ─────────────────────────────────────────────
# COLAB NGROK — MP3 SIQIB YUBORISH (tez)
# ─────────────────────────────────────────────

def extract_audio_mp3(video_path: Path, mp3_out: Path):
    """Videodan MP3 audio ajratish — Demucs uchun"""
    (
        ffmpeg.input(str(video_path))
        .audio
        .output(str(mp3_out), acodec="libmp3lame", audio_bitrate="128k", ac=2)
        .overwrite_output()
        .run(quiet=True)
    )


def separate_vocals_local(audio_path: Path, output_dir: Path, update_fn) -> Path | None:
    """
    Local Demucs yordamida ovozni musiqadan ajratish.
    --two-stems=vocals → 2 fayl:
      vocals.mp3    — faqat inson ovozi  (o'chiriladi)
      no_vocals.mp3 — BGM + SFX          (saqlanadi)

    Tezlik (CPU): 10 daqiqalik video → ~2-3 daqiqa
    Tezlik (GPU): 10 daqiqalik video → ~20-30 soniya
    """
    update_fn("Demucs: ovoz va musiqa ajratilmoqda...", 15)
    output_dir.mkdir(exist_ok=True)

    print("Demucs ishga tushirilmoqda...", flush=True)
    try:
        result = subprocess.run(
            [
                "python", "-m", "demucs",
                "--two-stems", "vocals",   # faqat 2 stem: vocals + no_vocals
                "--mp3",                    # MP3 formatda saqlash
                "--mp3-bitrate", "128",     # 128k sifat
                "--out", str(output_dir),
                str(audio_path),
            ],
            capture_output=True,
            text=True,
            timeout=1200,  # 20 daqiqa maksimum
        )

        if result.returncode != 0:
            print(f"  Demucs xato:\n{result.stderr[-500:]}", flush=True)
            return None

        # Demucs chiqarish joyi: output_dir/htdemucs/AUDIO_NAME/no_vocals.mp3
        candidates = list(output_dir.rglob("no_vocals.mp3"))
        if not candidates:
            # ba'zan .wav formatda ham chiqarishi mumkin
            candidates = list(output_dir.rglob("no_vocals.wav"))

        if not candidates:
            print("  no_vocals fayli topilmadi!", flush=True)
            return None

        bgm_path = candidates[0]
        print(f"✅ BGM ajratildi: {bgm_path} ({bgm_path.stat().st_size//1024}KB)", flush=True)
        update_fn("✅ Fon musiqa ajratildi!", 18)
        return bgm_path

    except FileNotFoundError:
        print("  Demucs o'rnatilmagan! pip install demucs", flush=True)
        update_fn("⚠️ Demucs topilmadi — pip install demucs", 18)
        return None
    except subprocess.TimeoutExpired:
        print("  Demucs timeout (20 daqiqa)", flush=True)
        return None
    except Exception as e:
        print(f"  Demucs xato: {e}", flush=True)
        return None


# ─────────────────────────────────────────────
# AUDIO TIMELINE — OVERLAP YO'Q
# ─────────────────────────────────────────────

def build_dubbed_audio(
    segments: list, tts_dir: Path, bgm_path: Path | None, total_ms: int
) -> Path:
    if bgm_path and bgm_path.exists() and bgm_path.stat().st_size > 1000:
        print(f"  BGM yuklanmoqda: {bgm_path}", flush=True)
        asosiy_trek = AudioSegment.from_file(str(bgm_path))
        if len(asosiy_trek) < total_ms + 3000:
            loops = (total_ms + 3000) // len(asosiy_trek) + 1
            asosiy_trek = asosiy_trek * loops
        asosiy_trek = (asosiy_trek[:total_ms + 3000]) - 4
    else:
        asosiy_trek = AudioSegment.silent(duration=total_ms + 3000, frame_rate=24000)

    prev_end_ms = 0
    for i, seg in enumerate(segments):
        seg_path = tts_dir / f"seg_{i:05d}.mp3"
        if not seg_path.exists() or seg_path.stat().st_size < 100:
            prev_end_ms = seg["end_ms"]
            continue
        try:
            ovoz = AudioSegment.from_mp3(str(seg_path))
        except Exception as e:
            print(f"  Audio xato {i}: {e}", flush=True)
            continue

        haqiqiy_boshlanish = max(seg["start_ms"], prev_end_ms)
        slot_ms = seg["end_ms"] - seg["start_ms"]
        if len(ovoz) > slot_ms * 1.2:
            ovoz = ovoz[:int(slot_ms * 1.2)]

        if haqiqiy_boshlanish < len(asosiy_trek):
            asosiy_trek = asosiy_trek.overlay(ovoz, position=haqiqiy_boshlanish)
        prev_end_ms = haqiqiy_boshlanish + len(ovoz)

    audio_path = tts_dir.parent / "final_audio.mp3"
    asosiy_trek.export(str(audio_path), format="mp3", bitrate="128k")
    print(f"✅ Audio trek: {len(asosiy_trek)/1000:.1f}s", flush=True)
    return audio_path


def merge_video_audio(video_path: Path, audio_path: Path, output_path: Path):
    (
        ffmpeg.output(
            ffmpeg.input(str(video_path)).video,
            ffmpeg.input(str(audio_path)).audio,
            str(output_path),
            vcodec="copy",
            acodec="aac",
            audio_bitrate="128k",
        )
        .overwrite_output()
        .run(quiet=True)
    )


# ─────────────────────────────────────────────
# ASOSIY JARAYON
# ─────────────────────────────────────────────

async def process_video(
    job_id: str, video_path: Path, sub_content: str,
    api_key: str, model: str,
    use_vocal_separation: bool,
    yt_meta: dict | None = None,
):
    job_dir = WORK_DIR / job_id

    def update(msg: str, progress: int):
        jobs[job_id]["message"] = msg
        jobs[job_id]["progress"] = min(progress, 99)
        print(f"[{progress:3d}%] {msg}", flush=True)

    try:
        # 1. Parse + Birlashtirish
        update("Subtitle o'qilmoqda...", 13)
        raw_segments = parse_srt(sub_content)
        if not raw_segments:
            raise ValueError("Subtitle faylidan hech narsa o'qilmadi.")
        update("Gaplar birlashtirilmoqda...", 15)
        segments = merge_into_sentences(raw_segments)
        update(f"✅ {len(segments)} butun gap", 17)

        # 2. Vocal separation — Local Demucs
        bgm_path = None
        if use_vocal_separation:
            update("Videodan audio ajratilmoqda...", 14)
            mp3_path = job_dir / "original_audio.mp3"
            await asyncio.get_event_loop().run_in_executor(
                None, extract_audio_mp3, video_path, mp3_path
            )
            demucs_dir = job_dir / "demucs_out"
            bgm_path = await asyncio.get_event_loop().run_in_executor(
                None, separate_vocals_local, mp3_path, demucs_dir, update
            )
            if not bgm_path:
                update("⚠️ BGM ajratilmadi — sukunat bilan davom etilmoqda", 20)

        # 3. Gemini tarjima (subtitle + tavsif parallel)
        update("Gemini dublyaj tarjimasi...", 22)
        desc_task = None
        if yt_meta and yt_meta.get("description"):
            desc_task = asyncio.create_task(
                translate_description(yt_meta["description"], api_key, model)
            )

        segments = await translate_with_gemini(segments, api_key, model, update)
        update("✅ Tarjima tugadi", 50)

        # Tavsif natijasini kutish
        desc_uz = ""
        if desc_task:
            try:
                desc_uz = await desc_task
            except Exception:
                desc_uz = yt_meta.get("description", "")

        with open(job_dir / "subtitles.json", "w", encoding="utf-8") as f:
            json.dump(segments, f, ensure_ascii=False, indent=2)

        # 4. Parallel TTS
        tts_dir = job_dir / "tts"
        await generate_all_tts_parallel(segments, tts_dir, update)
        update("✅ Ovozlar tayyor", 78)

        # 5. Audio timeline
        update("Audio timeline yig'ilmoqda...", 80)
        last_ms = max(s["end_ms"] for s in segments) if segments else 60000
        final_audio = await asyncio.get_event_loop().run_in_executor(
            None, build_dubbed_audio, segments, tts_dir, bgm_path, last_ms
        )
        update("✅ Audio tayyor", 88)

        # 6. Video + Audio
        update("Video audio bilan birlashtirilmoqda...", 92)
        output_path = job_dir / "final_translated.mp4"
        await asyncio.get_event_loop().run_in_executor(
            None, merge_video_audio, video_path, final_audio, output_path
        )

        jobs[job_id].update({
            "status": "done", "progress": 100,
            "message": "✅ Tayyor!",
            "output_file": str(output_path),
            "segment_count": len(segments),
            "yt_title":          yt_meta.get("title", "") if yt_meta else "",
            "yt_url":            yt_meta.get("url", "") if yt_meta else "",
            "yt_description":    yt_meta.get("description", "") if yt_meta else "",
            "yt_description_uz": desc_uz,
        })
        print("="*50 + "\n✅ TAYYOR!\n" + "="*50, flush=True)

    except Exception as e:
        import traceback; traceback.print_exc()
        jobs[job_id].update({"status": "error", "message": f"Xato: {str(e)}"})


async def process_youtube(
    job_id: str, yt_url: str, lang: str,
    api_key: str, model: str,
    use_vocal_separation: bool,
):
    job_dir = WORK_DIR / job_id
    job_dir.mkdir(exist_ok=True)

    def update(msg: str, progress: int):
        jobs[job_id]["message"] = msg
        jobs[job_id]["progress"] = min(progress, 99)
        print(f"[{progress:3d}%] {msg}", flush=True)

    try:
        # Video meta (title, description) oldindan olinadi
        update("Video ma'lumotlari olinmoqda...", 1)
        yt_meta = await asyncio.get_event_loop().run_in_executor(
            None, yt_get_info, yt_url
        )

        sub_content = yt_download_subtitle(yt_url, lang, job_dir, update)
        update("✅ Subtitle yuklandi", 8)

        update("Video yuklanmoqda...", 9)
        video_path = job_dir / "original_video.mp4"
        await asyncio.get_event_loop().run_in_executor(
            None, yt_download_video, yt_url, video_path, update
        )
        update("✅ Video yuklandi", 12)

        await process_video(
            job_id, video_path, sub_content,
            api_key, model, use_vocal_separation, yt_meta
        )

    except Exception as e:
        import traceback; traceback.print_exc()
        jobs[job_id].update({"status": "error", "message": f"Xato: {str(e)}"})


# ─────────────────────────────────────────────
# API
# ─────────────────────────────────────────────

@app.post("/api/translate")
async def start_translation(
    background_tasks: BackgroundTasks,
    mode: str = Form(...),
    model: str = Form(...),
    vocal_separation: str = Form("false"),
    video_file: UploadFile = File(None),
    subtitle_file: UploadFile = File(None),
    yt_url: str = Form(""),
    yt_lang: str = Form("en"),
):
    api_key = GEMINI_API_KEY
    if not api_key or api_key == "your_api_key_here":
        return JSONResponse({"error": ".env faylda GEMINI_API_KEY o'rnatilmagan!"}, status_code=400)

    use_vs = vocal_separation.lower() == "true"
    job_id = str(uuid.uuid4())
    (WORK_DIR / job_id).mkdir(exist_ok=True)
    jobs[job_id] = {"status": "processing", "progress": 1, "message": "Boshlandi..."}

    if mode == "youtube":
        if not yt_url:
            return JSONResponse({"error": "YouTube havolasi kiritilmadi"}, status_code=400)
        background_tasks.add_task(
            process_youtube, job_id, yt_url, yt_lang,
            api_key, model, use_vs
        )
    else:
        if not video_file or not subtitle_file:
            return JSONResponse({"error": "Video va subtitle fayl kerak"}, status_code=400)

        video_path = WORK_DIR / job_id / "original_video.mp4"
        with open(video_path, "wb") as f:
            f.write(await video_file.read())
        sub_bytes = await subtitle_file.read()
        try:
            sub_content = sub_bytes.decode("utf-8")
        except UnicodeDecodeError:
            sub_content = sub_bytes.decode("utf-8-sig", errors="replace")

        background_tasks.add_task(
            process_video, job_id, video_path, sub_content,
            api_key, model, use_vs
        )

    return {"job_id": job_id}


@app.get("/api/status/{job_id}")
async def get_status(job_id: str):
    job = jobs.get(job_id)
    if not job:
        return JSONResponse({"status": "not_found"}, status_code=404)
    return job


@app.get("/api/download/{job_id}")
async def download_result(job_id: str):
    job = jobs.get(job_id)
    if not job or job.get("status") != "done":
        return JSONResponse({"error": "Fayl tayyor emas"}, status_code=404)
    f = job.get("output_file")
    if not f or not Path(f).exists():
        return JSONResponse({"error": "Fayl topilmadi"}, status_code=404)
    return FileResponse(path=f, media_type="video/mp4", filename="uzbek_translated.mp4")


@app.get("/api/subtitles/{job_id}")
async def get_subtitles(job_id: str):
    p = WORK_DIR / job_id / "subtitles.json"
    if not p.exists():
        return JSONResponse({"error": "Topilmadi"}, status_code=404)
    with open(p, encoding="utf-8") as f:
        return json.load(f)