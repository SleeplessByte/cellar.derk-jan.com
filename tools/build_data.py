# /// script
# requires-python = ">=3.12"
# dependencies = ["openpyxl"]
# ///
"""Turns the spreadsheet, sources.md and the JSON files into data.json.

Usage: pnpm data:build

Reads and writes the private folder that CELLAR_DATA names.
"""

import json
import os
import re
import sys
from pathlib import Path

import openpyxl

DATA = Path(os.environ["CELLAR_DATA"])
TRANSLATED = ("group", "condition", "bestMoment", "country", "serveAt", "why")
LOOK = ("shape", "glass", "capsule", "finish", "wine")


def read_json(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def read_wines():
    """One dictionary per row of the Wines tab, keyed by column title."""
    sheet = openpyxl.load_workbook(DATA / "wines.xlsx", data_only=True)["Wines"]
    titles, *rows = sheet.iter_rows(values_only=True)
    return [dict(zip(titles, row)) for row in rows if row[0] is not None]


def read_sources():
    """The table in sources.md: ID, wine, what it says, link."""
    text = (DATA / "sources.md").read_text(encoding="utf-8")
    rows = re.findall(r"^\| (S\d+) \| [^|]+ \| ([^|]+) \| (https?://\S+) \|", text, re.MULTILINE)
    return {key: {"text": says.strip(), "url": url} for key, says, url in rows}


def split(text, separator):
    return [part.strip() for part in (text or "").split(separator) if part.strip()]


def to_record(row, bottle, sizes, sources):
    wine = str(row["ID"])
    labels = {side: {"image": f"{wine}{side[0]}.webp", **size} for side, size in sizes.items()}
    if "neck" in bottle:
        labels["neck"] = {"image": f"{wine}n.webp", **bottle["neck"]}
    return {
        "id": row["ID"],
        "producer": row["Producer"],
        "name": row["Wine"],
        "vintage": None if row["Vintage"] == "NV" else row["Vintage"],
        "type": row["Type"],
        "safeUntil": f"{row['Safe until']:%Y-%m-%d}",
        "bestMoment": row["Best for you"],
        "group": row["Drinking group"],
        "condition": row["Condition"],
        "grape": None if row["Grape"] == "Not stated" else row["Grape"],
        "region": row["Region"],
        "country": row["Country"],
        "alcohol": row["Alcohol"] if isinstance(row["Alcohol"], float) else None,
        "size": row["Size (ml)"],
        "lot": row["Lot code"],
        "basis": row["Window basis"],
        "why": row["Why / notes"],
        "sources": [sources[key] for key in split(row["Source IDs"], ",") if key != "Label"],
        "pairings": split(row["Pairings"], ";"),
        "pairingsFromLabel": row["Pairing basis"] == "Label",
        "serveAt": row["Serve at"],
        "mapRegion": bottle["region"],
        "look": {key: bottle[key] for key in LOOK if key in bottle},
        "labels": labels,
        "bottles": row["Bottles"],
    }


def find_problems(rows, bottles, sizes, sources, regions):
    seen = set()
    for row in rows:
        wine = str(row["ID"])
        name = f"{wine}, {row['Wine']}"
        if wine in seen:
            yield f"{name}: the ID is used twice"
        seen.add(wine)
        if not row["Pairings"] or not row["Serve at"]:
            yield f"{name}: pairings or temperature missing"
        for key in split(row["Source IDs"], ","):
            if key != "Label" and key not in sources:
                yield f"{name}: source {key} missing in sources.md"
        if wine not in bottles:
            yield f"{name}: missing in bottles.json"
        elif bottles[wine]["region"] not in regions:
            yield f"{name}: region missing in regions.json"
        if not isinstance(row["Bottles"], int) or row["Bottles"] < 1:
            yield f"{name}: the number of bottles is missing"
        sides = set(sizes.get(wine, {}))
        if "front" not in sides:
            yield f"{name}: the front label is missing, run pnpm data:labels"
        if "neck" in bottles.get(wine, {}):
            sides.add("neck")
        for side in sorted(sides):
            if not (DATA / "labels" / f"{wine}{side[0]}.webp").exists():
                yield f"{name}: the {side} label has no image"


def find_untranslated(wines, translations):
    """The English texts that the Dutch page would show; names are left out."""
    texts = {
        text
        for wine in wines
        for text in (
            *(wine[key] for key in TRANSLATED),
            *(source["text"] for source in wine["sources"]),
            *wine["pairings"],
        )
    }
    return sorted(texts - translations.keys())


def main():
    rows = read_wines()
    bottles = read_json("bottles.json")
    sizes = read_json("label_sizes.json")
    sources = read_sources()
    if problems := list(find_problems(rows, bottles, sizes, sources, read_json("regions.json")["regions"])):
        sys.exit("\n".join(problems))
    wines = [to_record(row, bottles[str(row["ID"])], sizes[str(row["ID"])], sources) for row in rows]
    text = json.dumps(wines, ensure_ascii=False, indent=1) + "\n"
    (DATA / "data.json").write_text(text, encoding="utf-8", newline="\n")
    print(f"data.json: {len(wines)} wines")
    if no_back := [str(wine["id"]) for wine in wines if "back" not in wine["labels"]]:
        print("Without a back label:", ", ".join(no_back))
    if untranslated := find_untranslated(wines, read_json("nl.json")):
        print("Not in nl.json, so in English on the Dutch page:", *untranslated, sep="\n- ")


if __name__ == "__main__":
    main()
