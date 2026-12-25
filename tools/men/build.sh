#!/bin/sh
# Aus Meshy-Modell + Zeichnungen werden bemalte, bewegliche Männer in public/battle/.
# Im Arbeitsordner (nicht im Repo) muss input/ liegen: roman.fbx, german.fbx (Meshy, Meshy 6 Lite),
# roman-sheet.png, german-sheet.png, roman-gear.png, german-gear.png (die Blätter aus vision/ in voller Größe).
# Bewegungen: einmal `node unpack-motions.mjs <mesh2motion-app>` und `python3 motions.py` (CC0), ergibt clips.npz.
# Braucht: pip install bpy numpy scipy opencv-python-headless trimesh embreex rtree xatlas ; gcc
set -e
T=$(cd "$(dirname "$0")" && pwd)
gcc -O3 -march=native -ffast-math -shared -fPIC -o rast.so "$T/rast.c" -lm
python3 "$T/load.py"            # FBX aufrecht, in Metern
python3 "$T/ao.py"              # weiche Verschattung
python3 "$T/warp.py"            # Zeichnungen passgenau auf den Umriss ziehen
python3 "$T/shell.py"           # unsichtbares Inneres entfernen
python3 "$T/low.py"             # leichte Fassungen: Kämpfer und Reihen
for n in roman german; do python3 "$T/bake.py" $n; python3 "$T/bake.py" $n far; done
python3 "$T/tex.py"; python3 "$T/tex.py" far
python3 "$T/rig.py"             # Skelett, starre Schulterplatten, Finger, Rock
python3 "$T/atlas.py"           # Ausrüstung aus den Blättern
python3 "$T/export.py"          # GLB + Bewegungen
