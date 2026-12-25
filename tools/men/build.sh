#!/bin/sh
# Aus den Rodin-Modellen in figures/ werden leichte, bewegliche Figuren in public/battle/.
# Aufruf in einem leeren Arbeitsordner: sh …/tools/men/build.sh
# Braucht: pip install bpy numpy scipy opencv-python-headless trimesh embreex rtree xatlas ; gcc ; npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp (im Arbeitsordner)
# Neue Figur: Blatt zeichnen lassen, mit cutout.py oder cutall.py zerschneiden, bei Rodin (Gen-2.5-Max, drei Ansichten) erzeugen, Skelett „human“ dazu, mit shrink.mjs nach figures/ legen, in figures.py eintragen.
# Bewegungen (nur bei Änderungen): node unpack-motions.mjs <mesh2motion-app> ; python3 motions.py ; python3 clips.py. Waffenbilder: atlas.py mit den Ausrüstungsblättern.
set -e
T=$(cd "$(dirname "$0")" && pwd); export PYTHONPATH="$T"; mkdir -p work out
cp "$T/unpack.mjs" . ; for f in "$T"/../../figures/*.glb; do node unpack.mjs "$f" "$(basename "$f" .glb)"; done
python3 "$T/skin.py"                      # Gelenke prüfen, Gewichte neu, Finger, Rock
for n in legionary warrior; do python3 "$T/lighten.py" $n; python3 "$T/pack.py" $n; done            # fein, für Kämpfe aus der Nähe
for n in legionary horseman eagle germanicus agrippina warrior rider priest arminius thusnelda; do python3 "$T/lighten.py" $n far; python3 "$T/pack.py" $n far; done
python3 "$T/things.py"                    # Pferde mit Gangarten, Türme mit Rädern, Adler, Stab
