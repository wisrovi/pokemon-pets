#!/usr/bin/env python3
"""
Automatic Pokédex & Sprite Synchronizer for wPokemon.

1. Downloads missing Gen 6-8 starter sprites from PMD Sprite Collab and converts
   their Walk-Anim.png sheets into wPokemon's 4x12 grid (128x384 or 192x576).
2. Fetches all species metadata (evolutions, rarity, types) from PokeAPI CSVs
   and cross-checks against PMD Sprite Collab's tracker.json to generate
   `extension/media/extended-pokedex.json` with automatic Sprite Coin pricing.
"""

import csv
import io
import json
import urllib.request
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
SPRITES_DIR = REPO_ROOT / "extension" / "media" / "sprites" / "pokemons"
OUT_JSON = REPO_ROOT / "extension" / "media" / "extended-pokedex.json"

PMD_TRACKER_URL = "https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/tracker.json"
PMD_SPRITE_BASE = "https://raw.githubusercontent.com/PMDCollab/SpriteCollab/master/sprite"
POKEAPI_SPECIES_CSV = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species.csv"
POKEAPI_TYPES_CSV = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_types.csv"
POKEAPI_TYPE_NAMES_CSV = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/types.csv"

# Base species already included offline in extension/src/game-data.ts (including Gen 6-8 starters)
BASE_SPECIES_IDS = {
    1, 2, 3, 4, 5, 6, 7, 8, 9, 25, 26, 52, 41, 42, 133, 134, 135, 136, 196, 197, 470, 471, 700, 92, 93, 94,
    152, 153, 154, 155, 156, 157, 158, 159, 160, 175, 176, 468,
    252, 253, 254, 255, 256, 257, 258, 259, 260,
    387, 388, 389, 390, 391, 392, 393, 394, 395, 403, 404, 405, 447, 448,
    495, 496, 497, 498, 499, 500, 501, 502, 503, 570, 571,
    650, 651, 652, 653, 654, 655, 656, 657, 658,
    722, 723, 724, 725, 726, 727, 728, 729, 730,
    810, 811, 812, 813, 814, 815, 816, 817, 818,
}

GEN6_8_STARTERS: List[Tuple[int, str, int]] = [
    (653, "fennekin", 32), (654, "braixen", 32), (655, "delphox", 32),
    (656, "froakie", 32), (657, "frogadier", 32), (658, "greninja", 32),
    (722, "rowlet", 32), (723, "dartrix", 32), (724, "decidueye", 48),
    (725, "litten", 32), (726, "torracat", 32), (727, "incineroar", 48),
    (728, "popplio", 32), (729, "brionne", 32), (730, "primarina", 48),
    (810, "grookey", 32), (811, "thwackey", 32), (812, "rillaboom", 48),
    (813, "scorbunny", 32), (814, "raboot", 32), (815, "cinderace", 48),
    (816, "sobble", 32), (817, "drizzile", 32), (818, "inteleon", 48),
]


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "wpokemon-pokedex-sync/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read()


def parse_walk_frame_size(anim_xml_bytes: bytes) -> Tuple[int, int]:
    root = ET.fromstring(anim_xml_bytes)
    for anim in root.findall(".//Anim"):
        name = anim.findtext("Name")
        if name == "Walk":
            fw = int(anim.findtext("FrameWidth") or "32")
            fh = int(anim.findtext("FrameHeight") or "32")
            return fw, fh
    return 32, 32


def convert_pmd_walk_to_sheet(walk_bytes: bytes, fw: int, fh: int, target_size: int) -> Image.Image:
    src = Image.open(io.BytesIO(walk_bytes)).convert("RGBA")
    cols = max(1, src.width // fw)
    rows = max(1, src.height // fh)
    out = Image.new("RGBA", (target_size * 4, target_size * 12), (0, 0, 0, 0))

    for row in range(8):
        src_row = min(row, rows - 1)
        for col in range(4):
            src_col = col % cols
            crop = src.crop((src_col * fw, src_row * fh, (src_col + 1) * fw, (src_row + 1) * fh))
            if (fw, fh) != (target_size, target_size):
                crop = crop.resize((target_size, target_size), Image.Resampling.NEAREST)
            out.paste(crop, (col * target_size, row * target_size))

    # Fill idle (8), special (9), sleep (10-11) from down-facing walk frames
    for extra_row in (8, 9, 10, 11):
        for col in range(4):
            src_col = 0 if extra_row >= 10 else (col % cols)
            crop = src.crop((src_col * fw, 0, (src_col + 1) * fw, fh))
            if (fw, fh) != (target_size, target_size):
                crop = crop.resize((target_size, target_size), Image.Resampling.NEAREST)
            out.paste(crop, (col * target_size, extra_row * target_size))

    return out


def download_missing_starters() -> int:
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    downloaded = 0
    for pid, slug, target_size in GEN6_8_STARTERS:
        dest = SPRITES_DIR / f"{slug}.png"
        if dest.exists():
            continue
        pmd_id = f"{pid:04d}"
        try:
            walk_bytes = fetch_bytes(f"{PMD_SPRITE_BASE}/{pmd_id}/Walk-Anim.png")
            try:
                xml_bytes = fetch_bytes(f"{PMD_SPRITE_BASE}/{pmd_id}/AnimData.xml")
                fw, fh = parse_walk_frame_size(xml_bytes)
            except Exception:
                fw, fh = target_size, target_size
            sheet = convert_pmd_walk_to_sheet(walk_bytes, fw, fh, target_size)
            sheet.save(dest, "PNG")
            downloaded += 1
        except Exception as exc:
            print(f"[WARN] Could not download starter {slug} ({pmd_id}): {exc}")
    return downloaded


def compute_rarity(is_legendary: bool, is_mythical: bool, capture_rate: int) -> Tuple[str, int]:
    if is_legendary or is_mythical:
        return "legendary", 200
    if capture_rate <= 45:
        return "rare", 100
    if capture_rate <= 120:
        return "uncommon", 50
    return "common", 25


def format_name(identifier: str) -> str:
    return " ".join(part.capitalize() for part in identifier.split("-"))


def build_extended_pokedex() -> Dict[str, Any]:
    tracker = json.loads(fetch_bytes(PMD_TRACKER_URL).decode("utf-8"))
    type_names_raw = csv.DictReader(io.StringIO(fetch_bytes(POKEAPI_TYPE_NAMES_CSV).decode("utf-8")))
    type_map = {int(r["id"]): r["identifier"] for r in type_names_raw}

    pokemon_types_raw = csv.DictReader(io.StringIO(fetch_bytes(POKEAPI_TYPES_CSV).decode("utf-8")))
    species_types: Dict[int, List[str]] = defaultdict(list)
    for r in pokemon_types_raw:
        pid = int(r["pokemon_id"])
        if pid <= 1025:
            tname = type_map.get(int(r["type_id"]), "normal")
            species_types[pid].append(tname)

    species_raw = list(csv.DictReader(io.StringIO(fetch_bytes(POKEAPI_SPECIES_CSV).decode("utf-8"))))
    by_id: Dict[int, Dict[str, Any]] = {}
    children: Dict[int, List[int]] = defaultdict(list)

    for r in species_raw:
        sid = int(r["id"])
        pmd_key = f"{sid:04d}"
        t_entry = tracker.get(pmd_key, {})
        if int(t_entry.get("sprite_complete", 0) or 0) <= 0:
            continue
        parent = int(r["evolves_from_species_id"]) if r["evolves_from_species_id"] else None
        is_leg = r["is_legendary"] == "1"
        is_myth = r["is_mythical"] == "1"
        cap_rate = int(r["capture_rate"] or "255")
        rarity, cost = compute_rarity(is_leg, is_myth, cap_rate)
        by_id[sid] = {
            "id": sid,
            "pmdId": pmd_key,
            "identifier": r["identifier"],
            "name": format_name(r["identifier"]),
            "generation": int(r["generation_id"] or "1"),
            "parent": parent,
            "rarityTier": rarity,
            "spriteCoinCost": cost,
            "types": species_types.get(sid, ["normal"]),
        }
        if parent is not None:
            children[parent].append(sid)

    # Build evolutionary families rooted at base forms (excluding BASE_SPECIES_IDS)
    families: List[Dict[str, Any]] = []
    for sid, info in sorted(by_id.items()):
        if sid in BASE_SPECIES_IDS:
            continue
        # Only root if no parent in by_id
        if info["parent"] is not None and info["parent"] in by_id:
            continue

        forms: List[Dict[str, Any]] = []
        queue: List[Tuple[int, int]] = [(sid, 0)]
        visited = set()
        max_rarity = info["rarityTier"]
        max_cost = info["spriteCoinCost"]

        while queue:
            cur_id, depth = queue.pop(0)
            if cur_id in visited or cur_id not in by_id:
                continue
            visited.add(cur_id)
            cur = by_id[cur_id]
            if cur["spriteCoinCost"] > max_cost:
                max_cost = cur["spriteCoinCost"]
                max_rarity = cur["rarityTier"]
            candy_cost = 0 if depth == 0 else (15 if depth == 1 else 30)
            forms.append({
                "id": cur_id,
                "pmdId": cur["pmdId"],
                "name": cur["name"],
                "sprite": cur["identifier"].replace("-", "_"),
                "spriteSize": 32,
                "candyCost": candy_cost,
            })
            for ch_id in children.get(cur_id, []):
                queue.append((ch_id, depth + 1))

        families.append({
            "id": sid,
            "name": info["name"],
            "generation": info["generation"],
            "rarityTier": max_rarity,
            "spriteCoinCost": max_cost,
            "types": info["types"],
            "forms": forms,
        })

    return {
        "version": 1,
        "count": len(families),
        "species": families,
    }


def main() -> None:
    dl = download_missing_starters()
    print(f"Downloaded/converted {dl} missing Gen 6-8 starter sprites into {SPRITES_DIR}")
    catalog = build_extended_pokedex()
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(catalog, separators=(",", ":")), encoding="utf-8")
    print(f"Generated {OUT_JSON} with {catalog['count']} extended Pokémon families ({OUT_JSON.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
