#!/usr/bin/env python3
"""
Reads an OpenStreetMap extract (.osm.pbf) and writes the named features the catalogue's OpenStreetMap sources can use,
one JSON line each, in the shape an Overpass "out center tags" answer has: {type, id, tags, lat, lon} for a node,
{type, id, tags, center: {lat, lon}} for a way or relation (the middle of its bounding box). Run by osm-collect.mjs,
which decides what belongs to which source.

A country's file holds hundreds of millions of points, so locations are never indexed whole: the first pass picks the
features, the next ones read only the ways and points those features are made of.

Usage: osm-extract.py IN.osm.pbf OUT.jsonl      Needs: pip install osmium
"""
import json
import sys

import osmium
from osmium import osm
from osmium.filter import IdFilter, KeyFilter

KEYS = ("craft", "healthcare", "healthcare:speciality")


def box_center(points):
    lats = [p[0] for p in points]
    lons = [p[1] for p in points]
    return {"lat": round((min(lats) + max(lats)) / 2, 7), "lon": round((min(lons) + max(lons)) / 2, 7)}


def extract(path):
    out, way_nodes, rel_members = [], {}, {}
    for o in osmium.FileProcessor(path).with_filter(KeyFilter(*KEYS)):
        tags = {t.k: t.v for t in o.tags}
        if not tags.get("name"):
            continue
        if o.is_node():
            out.append({"type": "node", "id": o.id, "lat": round(o.location.lat, 7), "lon": round(o.location.lon, 7), "tags": tags})
        elif o.is_way():
            way_nodes[o.id] = [n.ref for n in o.nodes]
            out.append({"type": "way", "id": o.id, "tags": tags})
        elif o.is_relation():
            rel_members[o.id] = [(m.type, m.ref) for m in o.members]
            out.append({"type": "relation", "id": o.id, "tags": tags})
    member_ways = {ref for ms in rel_members.values() for t, ref in ms if t == "w"} - way_nodes.keys()
    extra = {}
    if member_ways:
        for o in osmium.FileProcessor(path, osm.WAY).with_filter(IdFilter(member_ways)):
            extra[o.id] = [n.ref for n in o.nodes]
    all_ways = {**extra, **way_nodes}
    needed = {n for ns in all_ways.values() for n in ns} | {ref for ms in rel_members.values() for t, ref in ms if t == "n"}
    at = {}
    if needed:
        for o in osmium.FileProcessor(path, osm.NODE).with_filter(IdFilter(needed)):
            at[o.id] = (o.location.lat, o.location.lon)
    for f in out:
        if f["type"] == "node":
            continue
        if f["type"] == "way":
            refs = way_nodes[f["id"]]
        else:
            refs = [n for t, ref in rel_members[f["id"]] for n in ([ref] if t == "n" else all_ways.get(ref, []) if t == "w" else [])]
        points = [at[n] for n in refs if n in at]
        if points:
            f["center"] = box_center(points)
    # A feature with no known position (its points lie outside the extract) can't be given a city.
    return [f for f in out if "lat" in f or "center" in f]


if __name__ == "__main__":
    found = extract(sys.argv[1])
    with open(sys.argv[2], "w", encoding="utf-8") as fh:
        for f in found:
            fh.write(json.dumps(f, ensure_ascii=False) + "\n")
    print(f"{len(found)} named features")
