#!/usr/bin/env python3
"""Build src/data/gym-leaders.json from github.com/domtronn/nuzlocke.data.

Usage: git clone https://github.com/domtronn/nuzlocke.data
       python scripts/build_gym_leaders.py nuzlocke.data
"""
import csv, io, json, re, sys, urllib.request
from pathlib import Path

GAMES = {"rb": "Red / Blue", "yel": "Yellow", "gsc": "Gold / Silver / Crystal",
         "rs": "Ruby / Sapphire", "em": "Emerald", "frlg": "FireRed / LeafGreen",
         "dp": "Diamond / Pearl", "plat": "Platinum", "hgss": "HeartGold / SoulSilver",
         "bw": "Black / White", "b2w2": "Black 2 / White 2", "xy": "X / Y",
         "oras": "Omega Ruby / Alpha Sapphire", "sm": "Sun / Moon (trials)",
         "usum": "Ultra Sun / Ultra Moon (trials)", "swsh": "Sword / Shield",
         "bdsp": "Brilliant Diamond / Shining Pearl", "sv": "Scarlet / Violet"}
API = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/"

def table(name):
    return list(csv.DictReader(io.StringIO(urllib.request.urlopen(API + name + ".csv").read().decode())))

def slug(text):
    text = text.strip().lower().replace("♀", "-f").replace("♂", "-m").replace("é", "e")
    return re.sub(r"[^a-z0-9-]", "", re.sub(r"[\s_]+", "-", text))

species = {r["id"]: r["identifier"] for r in table("pokemon_species")}
# Same naming rule as seed_pokedex.py: default forms use the species name.
names = {}
for r in table("pokemon"):
    name = species[r["species_id"]] if r["is_default"] == "1" else r["identifier"]
    names[name] = names[r["identifier"]] = name
squash = {k.replace("-", ""): v for k, v in names.items()}
moves = {r["identifier"].replace("-", ""): r["identifier"] for r in table("moves")}

def pokemon_name(raw):
    s = slug(raw)
    s = re.sub(r"-alolan?$", "-alola", s)
    s = re.sub(r"-galarian$", "-galar", s)
    s = re.sub(r"-hisuian$", "-hisui", s)
    return names.get(s) or squash.get(s.replace("-", ""))

def parse(path):
    leaders, current, problems = [], None, []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line.startswith("--"):
            f = line[2:].split("|") + ["", ""]
            current = None
            if re.match(r"k?\d", f[0]):  # numbered entries are gyms / trials
                current = {"id": f[0], "name": f[1].strip(), "type": f[2].strip().lower(), "team": []}
                leaders.append(current)
        elif current and "|" in line and line[0] not in "#=":
            f = [x.strip() for x in line.split("|")] + [""] * 7
            raw = f[0].split(">")[0]
            level = re.match(r"\d+", f[1])
            name = pokemon_name(raw)
            if not name:
                problems.append(f"pokemon {raw}")
            found = []
            for m in filter(None, f[2].split(",")):
                key = slug(m).replace("-", "")
                if key in moves:
                    found.append(moves[key])
                else:
                    problems.append(f"move {m}")
            current["team"].append({"pokemon": name or slug(raw), "level": int(level[0]) if level else None,
                                    "moves": found, "ability": slug(f[3]) or None,
                                    "item": slug(f[4]) or None, "starter": slug(f[5]) or None})
    return [l for l in leaders if l["team"]], problems

source = Path(sys.argv[1]) / "leagues"
games = []
for key, title in GAMES.items():
    leaders, problems = parse(source / f"{key}.txt")
    games.append({"id": key, "name": title, "leaders": leaders})
    print(f"{key:5} {len(leaders):3} fights, {len(problems)} problems {sorted(set(problems))[:6]}")
out = Path(__file__).resolve().parents[1] / "src/data/gym-leaders.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(games, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
