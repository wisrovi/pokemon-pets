#!/usr/bin/env python3
"""Builds a narrated 1080x1920 marketing video for wPokemon v1.16.0 (Stealth Passive Gym PvP League)."""
import asyncio
import os
import subprocess
from PIL import Image, ImageDraw, ImageFont, ImageSequence

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "docs", "media")
TMP_DIR = "/tmp/wpokemon_gym_video_build"
FINAL_MP4 = os.path.join(OUT_DIR, "wpokemon_v1_16_gym_marketing.mp4")

W, H = 1080, 1920
FPS = 30

SCENES = [
    {
        "id": "g1_intro",
        "text": "Nuevo en wPokemon uno punto dieciséis: llegan los Gimnasios Pokémon con Liga PvP Pasiva y Modo Sigilo para equipos de desarrollo.",
        "badge": "NUEVO EN WPOKEMON v1.16.0",
        "title": "Gimnasios & Liga PvP",
        "subtitle": "Defiende tu granja sin dejar de programar",
        "media": "/tmp/gym_gif_frames3/f1.png",
        "accent": (74, 222, 128),
        "bullets": [
            "Construye hasta 2 Gimnasios por 500G",
            "Asigna hasta 3 Pokémon defensores",
            "Muévelo libremente en Modo Construcción",
        ],
    },
    {
        "id": "g2_battery",
        "text": "Mientras programas y sumas puntos para la Arena, tu Gimnasio carga cinco veces más lento. Al llegar al cien por ciento, muestra una discreta batería sobre el tejado.",
        "badge": "RITMO ANTI-SPAM · CARGA 0.2x",
        "title": "Batería 5× Más Lenta",
        "subtitle": "Eventos especiales, cero spam en pantalla",
        "media": "/tmp/gym_gif_frames3/f2.png",
        "accent": (56, 189, 248),
        "bullets": [
            "Carga pasiva 5× más lenta que la Arena 1v1",
            "Reto manual o cola silenciosa sin perder carga",
            "Opción Auto-Accept al 100% + bloqueo BUSY",
        ],
    },
    {
        "id": "g3_stealth",
        "text": "Al emparejar dos Gimnasios cargados, se abre una tarjeta discreta camuflada con los colores del editor, mostrando los dos Gimnasios y sus Pokébolas en combate por relevos.",
        "badge": "CAMUFLAJE IDE · MODO SIGILO",
        "title": "Combate 3v3 por Relevos",
        "subtitle": "Opacidad 38% por defecto · Control+Alt+H oculta al instante",
        "media": os.path.join(ROOT, "extension", "media", "gym-pvp-demo.gif"),
        "accent": (250, 204, 21),
        "bullets": [
            "Opacidad 0.38 por defecto (0.92 al pasar el ratón)",
            "Ventajas elementales + bonus Lv.2 (+15%) y Lv.3 (+30%)",
            "Solo lo ven los 2 jugadores implicados (Unicast LAN)",
        ],
    },
    {
        "id": "g4_rewards",
        "text": "El ganador obtiene el doble de Sprite Coins, guardadas de forma segura en un archivo independiente, además de botín de Oro y medallas de defensa.",
        "badge": "2× SPRITE COINS · CARTERA BLINDADA",
        "title": "Doble Premio y Seguridad",
        "subtitle": "Tus Sprite Coins nunca se pierden al importar saves",
        "media": "/tmp/gym_gif_frames3/f6.png",
        "accent": (168, 85, 247),
        "bullets": [
            "2× Sprite Coins para el ganador (2 / 4 / 6 según nivel)",
            "Botín de Oro seguro (10%, entre 50G y 250G)",
            "wpokemon-wallet.json protege monedas y compras",
        ],
    },
    {
        "id": "g5_native_binary",
        "text": "Y si activas el binario nativo, la experiencia visual se enriquece al máximo: batallas a sesenta cuadros por segundo, fondo transparente sobre tu código, efectos de impacto y barras de vida sin robar el foco del editor.",
        "badge": "EXPERIENCIA VISUAL · BINARIO NATIVO",
        "title": "Arena Nativa 60 FPS",
        "subtitle": "Overlay transparente y fluido sobre tu IDE",
        "media": os.path.join(ROOT, "extension", "media", "arena-battle-demo.gif"),
        "accent": (248, 113, 113),
        "bullets": [
            "Renderizado nativo 60 FPS con fondo transparente",
            "Efectos elementales, barras HP y zero focus-steal",
            "Auto-descarga y arranque pasivo (nativeArenaAutoStart)",
        ],
    },
]


def load_font(size, bold=False):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def wrap_text(draw, text, font, max_w):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        test = (cur + " " + w).strip()
        bbox = draw.textbbox((0, 0), test, font=font)
        if bbox[2] <= max_w:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def get_audio_duration(path):
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", path],
        text=True,
    ).strip()
    return float(out)


async def gen_audio(idx, scene):
    import edge_tts
    out_mp3 = os.path.join(TMP_DIR, f"{scene['id']}.mp3")
    comm = edge_tts.Communicate(scene["text"], "es-ES-AlvaroNeural", rate="+6%")
    await comm.save(out_mp3)
    return out_mp3


def load_media_frames(path):
    img = Image.open(path)
    frames = []
    if getattr(img, "is_animated", False):
        for fr in ImageSequence.Iterator(img):
            frames.append(fr.convert("RGBA"))
    else:
        frames.append(img.convert("RGBA"))
    return frames


def make_scene_video(idx, scene, audio_path):
    dur = get_audio_duration(audio_path) + 0.35
    total_frames = max(1, int(round(dur * FPS)))
    frames_dir = os.path.join(TMP_DIR, f"frames_{idx}")
    os.makedirs(frames_dir, exist_ok=True)

    f_badge = load_font(28, bold=True)
    f_title = load_font(58, bold=True)
    f_sub = load_font(34, bold=False)
    f_bullet = load_font(32, bold=False)
    f_footer = load_font(24, bold=True)

    accent = scene["accent"]
    media_frames = load_media_frames(scene["media"])

    base = Image.new("RGBA", (W, H), (10, 15, 28, 255))
    d = ImageDraw.Draw(base)

    for y in range(0, H, 8):
        ratio = y / H
        r = int(10 + ratio * 12)
        g = int(15 + ratio * 18)
        b = int(28 + ratio * 24)
        d.rectangle([0, y, W, y + 8], fill=(r, g, b, 255))

    badge_txt = scene["badge"]
    bw = d.textbbox((0, 0), badge_txt, font=f_badge)[2] + 56
    bx = (W - bw) // 2
    d.rounded_rectangle([bx, 110, bx + bw, 174], radius=32, fill=(17, 24, 39, 255), outline=accent, width=3)
    d.text((W // 2, 142), badge_txt, font=f_badge, fill=accent, anchor="mm")

    y_cur = 230
    for line in wrap_text(d, scene["title"], f_title, W - 120):
        d.text((W // 2, y_cur), line, font=f_title, fill=(248, 250, 252, 255), anchor="mt")
        y_cur += 74
    y_cur += 10
    for line in wrap_text(d, scene["subtitle"], f_sub, W - 140):
        d.text((W // 2, y_cur), line, font=f_sub, fill=(148, 163, 184, 255), anchor="mt")
        y_cur += 44

    box_x, box_y, box_w, box_h = 60, 470, W - 120, 740
    d.rounded_rectangle([box_x - 4, box_y - 4, box_x + box_w + 4, box_y + box_h + 4], radius=24, fill=(15, 23, 42, 255), outline=accent, width=4)

    card_y = 1265
    d.rounded_rectangle([60, card_y, W - 60, card_y + 420], radius=24, fill=(15, 23, 42, 230), outline=(51, 65, 85, 255), width=2)
    by = card_y + 44
    for b_txt in scene["bullets"]:
        d.ellipse([96, by + 10, 114, by + 28], fill=accent)
        for line in wrap_text(d, b_txt, f_bullet, W - 220):
            d.text((136, by), line, font=f_bullet, fill=(226, 232, 240, 255))
            by += 44
        by += 26

    d.text((W // 2, 1785), "wPokemon v1.16.0 · Stealth Passive Gym PvP League", font=f_footer, fill=(148, 163, 184, 255), anchor="mm")

    scaled_media = []
    for mf in media_frames:
        mw, mh = mf.size
        scale = min((box_w - 16) / mw, (box_h - 16) / mh)
        nw, nh = max(1, int(mw * scale)), max(1, int(mh * scale))
        resample = Image.Resampling.NEAREST if mw < 600 else Image.Resampling.LANCZOS
        scaled_media.append(mf.resize((nw, nh), resample))

    for f_idx in range(total_frames):
        frame = base.copy()
        mf = scaled_media[(f_idx // 18) % len(scaled_media)]
        px = box_x + (box_w - mf.width) // 2
        py = box_y + (box_h - mf.height) // 2
        frame.paste(mf, (px, py), mf)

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
