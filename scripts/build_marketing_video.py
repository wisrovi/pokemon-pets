#!/usr/bin/env python3
"""Builds a narrated 1080x1920 marketing video for wPokemon v1.11 (Passive Developer Productivity)."""
import asyncio
import os
import subprocess
import sys
from PIL import Image, ImageDraw, ImageFont, ImageSequence

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "docs", "media")
TMP_DIR = "/tmp/wpokemon_video_build"
FINAL_MP4 = os.path.join(OUT_DIR, "wpokemon_v1_11_marketing.mp4")

W, H = 1080, 1920
FPS = 30

SCENES = [
    {
        "id": "s1_hook",
        "text": "¿Cansado de extensiones que te distraen? wPokemon no es un juego. Es una herramienta cien por ciento pasiva de productividad para desarrolladores en Visual Studio Code.",
        "badge": "NO ES UN JUEGO · PRODUCTIVIDAD PASIVA",
        "title": "wPokemon v1.11",
        "subtitle": "Cero distracciones. Tu código es el motor.",
        "media": os.path.join(ROOT, ".playwright-mcp", "page-2026-12-22T16-09-07-901Z.png"),
        "accent": (56, 189, 248),
        "bullets": ["0 min de juego manual requerido", "100% pasivo mientras programas", "Funciona en tu barra lateral de VS Code"],
    },
    {
        "id": "s2_productivity",
        "text": "Nunca te pide hacer clic ni roba tu foco. Cada refactor limpio, cada commit convencional y cada suite de tests en verde hace avanzar tu progreso automáticamente en segundo plano.",
        "badge": "MOTOR DE PRODUCTIVIDAD REAL",
        "title": "Código Limpio = Progreso",
        "subtitle": "Premia tus buenos hábitos de ingeniería",
        "media": os.path.join(ROOT, "extension", "media", "ai-milestones-demo.gif"),
        "accent": (52, 211, 153),
        "bullets": ["Bonus Clean Refactor (menos deuda técnica)", "Quality Gates: pre-commit y tests en Docker", "Misiones semanales de calidad de código"],
    },
    {
        "id": "s3_arena",
        "text": "Cuando completas bloques de trabajo profundo y pruebas en verde, la Arena se carga sola y lanza duelos automáticos sin interrumpir lo que estás programando.",
        "badge": "DUELOS 100% AUTOMÁTICOS",
        "title": "Arena Pasiva y Discreta",
        "subtitle": "Las batallas ocurren solas por tu esfuerzo",
        "media": os.path.join(ROOT, "extension", "media", "arena-battle-demo.gif"),
        "accent": (248, 113, 113),
        "bullets": ["Sin botones ni minijuegos que interrumpan", "Modo sigilo progresivo para videollamadas", "Torneos y Raids automáticos de equipo"],
    },
    {
        "id": "s4_economy",
        "text": "Tu constancia genera Sprite Coins visibles en tu barra inferior para desbloquear especies o conseguir Prismatic Balls con probabilidad épica de capturar Legendarios Shiny.",
        "badge": "ECONOMÍA PASIVA EN EL HUD",
        "title": "Sprite Coins & Prismatic Ball",
        "subtitle": "Premios reales visibles junto a tu reloj",
        "media": os.path.join(ROOT, "extension", "media", "build-mode-zoom-demo.gif"),
        "accent": (168, 85, 247),
        "bullets": ["Moneda prismática en tu barra de estado", "Prismatic Ball (25 Sprite Coins) -> 1/128 Shiny", "Probabilidad 1/256 Master · 1/512 Poké Ball"],
    },
    {
        "id": "s5_zen",
        "text": "Con gráficos pixel art en alta definición dos equis, bloqueo de distracciones Deep Work Lock durante tus sesiones Focus de veinticinco minutos y exportación en PNG.",
        "badge": "DISEÑADO PARA DEEP WORK",
        "title": "Nitidez 2x HD y Modo Zen",
        "subtitle": "Cero estrellas molestas, máximo enfoque",
        "media": os.path.join(ROOT, "extension", "media", "garden-webgl2-demo.gif"),
        "accent": (250, 204, 21),
        "bullets": ["Deep Work Lock en bloques Focus de 25 min", "Settings granulares: Eggs, Sparkles y Critters", "Exporta tu jardín en PNG y pincel de área"],
    },
    {
        "id": "s6_cta",
        "text": "Instala wPokemon gratis hoy en Visual Studio Code Marketplace, protege tu foco y convierte cada jornada de código en progreso real.",
        "badge": "DISPONIBLE EN VS CODE MARKETPLACE",
        "title": "Instala wPokemon Hoy",
        "subtitle": "wpokemon.wisrovi.dev · wpipe.wpokemon",
        "media": os.path.join(ROOT, "extension", "media", "garden-day.png"),
        "accent": (56, 189, 248),
        "bullets": ["958 tests verificados en Docker", "Migración 100% sin pérdidas con respaldo", "Gratis para desarrolladores y equipos"],
    },
]


def load_font(size, bold=False):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for c in candidates:
        if os.path.exists(c):
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def wrap_text(draw, text, font, max_w):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        test = (cur + " " + w).strip()
        bbox = draw.textbbox((0, 0), test, font=font)
        if bbox[2] - bbox[0] <= max_w:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def get_duration(audio_path):
    res = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", audio_path],
        capture_output=True, text=True, check=True
    )
    return float(res.stdout.strip())


async def gen_audio(idx, scene):
    import edge_tts
    out_mp3 = os.path.join(TMP_DIR, f"{scene['id']}.mp3")
    comm = edge_tts.Communicate(scene["text"], "es-ES-AlvaroNeural", rate="+4%")
    await comm.save(out_mp3)
    return out_mp3


def load_media_frames(path):
    if not os.path.exists(path):
        # Fallback solid card
        im = Image.new("RGBA", (920, 620), (30, 41, 59, 255))
        return [im]
    im = Image.open(path)
    frames = []
    if getattr(im, "is_animated", False):
        for fr in ImageSequence.Iterator(im):
            frames.append(fr.convert("RGBA"))
    else:
        frames.append(im.convert("RGBA"))
    return frames


def make_scene_video(idx, scene, audio_path):
    dur = get_duration(audio_path) + 0.45
    total_frames = max(1, int(dur * FPS))
    frames_dir = os.path.join(TMP_DIR, f"frames_{scene['id']}")
    os.makedirs(frames_dir, exist_ok=True)

    f_badge = load_font(28, bold=True)
    f_title = load_font(62, bold=True)
    f_sub = load_font(34, bold=False)
    f_bullet = load_font(30, bold=False)
    f_footer = load_font(26, bold=True)

    media_frames = load_media_frames(scene["media"])
    accent = scene["accent"]

    # Pre-render static background card
    base = Image.new("RGBA", (W, H), (10, 15, 28, 255))
    d = ImageDraw.Draw(base)

    # Subtle gradient bands
    for y in range(0, H, 8):
        ratio = y / H
        r = int(10 + ratio * 12)
        g = int(15 + ratio * 18)
        b = int(28 + ratio * 24)
        d.rectangle([0, y, W, y + 8], fill=(r, g, b, 255))

    # Top accent pill
    badge_txt = scene["badge"]
    bw = d.textbbox((0, 0), badge_txt, font=f_badge)[2] + 56
    bx = (W - bw) // 2
    d.rounded_rectangle([bx, 110, bx + bw, 174], radius=32, fill=(17, 24, 39, 255), outline=accent, width=3)
    d.text((W // 2, 142), badge_txt, font=f_badge, fill=accent, anchor="mm")

    # Title & subtitle
    y_cur = 230
    for line in wrap_text(d, scene["title"], f_title, W - 120):
        d.text((W // 2, y_cur), line, font=f_title, fill=(248, 250, 252, 255), anchor="mt")
        y_cur += 74
    y_cur += 10
    for line in wrap_text(d, scene["subtitle"], f_sub, W - 140):
        d.text((W // 2, y_cur), line, font=f_sub, fill=(148, 163, 184, 255), anchor="mt")
        y_cur += 44

    # Media frame box
    box_x, box_y, box_w, box_h = 60, 470, W - 120, 740
    d.rounded_rectangle([box_x - 4, box_y - 4, box_x + box_w + 4, box_y + box_h + 4], radius=24, fill=(15, 23, 42, 255), outline=accent, width=4)

    # Bullets card at bottom
    card_y = 1265
    d.rounded_rectangle([60, card_y, W - 60, card_y + 420], radius=24, fill=(15, 23, 42, 230), outline=(51, 65, 85, 255), width=2)
    by = card_y + 44
    for b_txt in scene["bullets"]:
        d.ellipse([96, by + 10, 114, by + 28], fill=accent)
        for line in wrap_text(d, b_txt, f_bullet, W - 220):
            d.text((136, by), line, font=f_bullet, fill=(226, 232, 240, 255))
            by += 44
        by += 26

    # Footer bar
    d.text((W // 2, 1785), "wPokemon · VS Code Productivity Extension · NOT A GAME", font=f_footer, fill=(148, 163, 184, 255), anchor="mm")

    # Pre-scale media frames to fit box cleanly preserving aspect ratio
    scaled_media = []
    for mf in media_frames:
        mw, mh = mf.size
        scale = min((box_w - 16) / mw, (box_h - 16) / mh)
        nw, nh = max(1, int(mw * scale)), max(1, int(mh * scale))
        resample = Image.Resampling.NEAREST if mw < 600 else Image.Resampling.LANCZOS
        scaled_media.append(mf.resize((nw, nh), resample))

    # Write frames (GIFs cycle at ~12 fps mapped onto 30 fps)
    for f_idx in range(total_frames):
        frame = base.copy()
        mf = scaled_media[(f_idx // 3) % len(scaled_media)]
        px = box_x + (box_w - mf.width) // 2
        py = box_y + (box_h - mf.height) // 2
        frame.paste(mf, (px, py), mf)

        # Progress bar at top
        prog = int(((idx + (f_idx / total_frames)) / len(SCENES)) * W)
        fd = ImageDraw.Draw(frame)
        fd.rectangle([0, 0, prog, 10], fill=accent)

        frame.convert("RGB").save(os.path.join(frames_dir, f"f_{f_idx:05d}.jpg"), quality=90)

    seg_mp4 = os.path.join(TMP_DIR, f"{scene['id']}.mp4")
    subprocess.run([
        "ffmpeg", "-y", "-framerate", str(FPS),
        "-i", os.path.join(frames_dir, "f_%05d.jpg"),
        "-i", audio_path,
        "-c:v", "libx264", "-preset", "fast", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-shortest",
        seg_mp4,
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return seg_mp4, dur


async def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(TMP_DIR, exist_ok=True)

    audios = await asyncio.gather(*(gen_audio(i, s) for i, s in enumerate(SCENES)))
    segments = []
    total_dur = 0.0
    for i, (s, aud) in enumerate(zip(SCENES, audios)):
        seg, dur = make_scene_video(i, s, aud)
        segments.append(seg)
        total_dur += dur
        print(f"Rendered {s['id']}: {dur:.2f}s")

    concat_list = os.path.join(TMP_DIR, "concat.txt")
    with open(concat_list, "w") as f:
        for seg in segments:
            f.write(f"file '{seg}'\n")

    subprocess.run([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", concat_list,
        "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
        FINAL_MP4,
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"DONE: {FINAL_MP4} ({total_dur:.2f}s, {os.path.getsize(FINAL_MP4)} bytes)")


if __name__ == "__main__":
    asyncio.run(main())
