#!/bin/sh
# Rebuilds docs/reel.webp: downloads the clips from Mixkit and titles them with titular. Needs macOS (titles behind people) and img2webp.
set -e
cd "$(dirname "$0")"
T="$PWD/../skills/titular/scripts/titular.mjs" OUT="$PWD/reel.webp" W="${1:-$(mktemp -d)}"
cd "$W"; rm -f list.txt
scene() { # clip start length text style extra...
  c=$1 s=$2 d=$3 text=$4 style=$5; shift 5
  [ -f "$c.mp4" ] || curl -sfL -A Mozilla/5.0 "https://assets.mixkit.co/videos/$c/$c-720.mp4" -o "$c.mp4"
  ffmpeg -v error -y -ss "$s" -i "$c.mp4" -t "$d" -an -vf "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=24" -crf 14 "cut-$c.mp4"
  node "$T" "$text" --style "$style" --over "cut-$c.mp4" --at 0.1 --dur "$(echo "$d - 0.2" | bc)" -o "done-$c.mp4" "$@"
  echo "file done-$c.mp4" >> list.txt
}
scene 452 0.4 3 'Move\nlike *this*' poster --behind
scene 1012 4 2.6 'The sea\n*kept its secrets*' editorial
scene 223 1 2.6 'Read *one page*\na day' marker
scene 32792 0 2.6 '*Run*' poster --behind --set color2=#ffffff
scene 4451 3 2.4 'Tokyo\n*after dark*' runway
scene 51314 5 2.4 '*Louder*' echo --behind --set size=20
scene 236 4 2.6 'Slow coffee,\n*fast morning*' supper
scene 4702 3 2.6 'notes on\n*spring*' gallery
ffmpeg -v error -y -f concat -i list.txt -c copy reel.mp4
rm -rf frames; mkdir frames; ffmpeg -v error -y -i reel.mp4 -vf "fps=20,scale=880:-1:flags=lanczos" frames/%04d.png
img2webp -loop 0 -d 50 -lossy -q 55 -m 4 frames/*.png -o "$OUT"
