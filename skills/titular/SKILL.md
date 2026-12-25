---
name: titular
description: Makes animated titles, lower thirds and captions for video that look designed. 22 title styles and 12 caption styles, rendered as a transparent overlay for any editor or burned onto the user's video, with the text placed where it can be read and, on macOS, behind the person. Use when the user wants text on a video, a title, hook, intro, chapter card, lower third, name tag, subtitles, karaoke or TikTok/Reels captions, or says their video text looks cheap or AI-made.
---

# titular

One script draws the title, checks it and renders it. You choose the words, the style and the moment.

`T=<this skill's folder>/scripts/titular.mjs`. It needs Node 22+, Chrome and ffmpeg. There is nothing else to install.

## Steps

1. **See the footage.** Run `ffprobe` for length and size, and look at two or three frames. Note the mood and when the person or subject is on screen.
2. **Write the title.** See "Words" below.
3. **Compare styles on the real footage.** `node $T sheet 'Your\n*title*' --over video.mp4 --at 2 -o sheet.png`, then open the picture. Pick two or three that suit the mood and tell the user which one you would use and why.
4. **Render.** `node $T 'Your\n*title*' --style editorial --over video.mp4 --at 2 -o out.mp4`
5. **Look at the result.** Extract a frame at the start, middle and end of each title and open them. Fix every line the script prints with `!`. Do not deliver a video you have not looked at.

If the user edits in Premiere, Final Cut, DaVinci or CapCut, leave out `--over`: the result is a transparent `.mov` they can drop on their timeline. Use the size and frame rate of their project (`--size 1920x1080 --fps 25`). `check` with `--over` still tells you where the text would be readable.

## Words

- Two to six words. A title is a headline, so cut every word that does not carry meaning.
- Break the line where a voice would pause, with `\n`.
- Put `*stars*` around the one idea that matters, usually on its own line. One accent per title.
- `chapter`, `gothic` and `nameplate` draw the marked words small: put them on their own line.
- Keep the user's language, accents and exact names.

## Style

`node $T list` prints every style with its use. Choose by subject, not by habit:

| The video is | Start with |
|---|---|
| Essay, interview, brand film | `editorial`, `cinema` |
| Fashion, beauty | `runway`, `soft` |
| Tip, tutorial, hook | `marker`, `circled`, `studio` |
| Sport, music, launch | `poster --behind`, `echo`, `flex`, `block` |
| Food, home, craft | `supper`, `sweet` |
| Travel, documentary | `tall`, `cinema` |
| Someone speaking | `nameplate` |

Use one style for the whole video, plus `nameplate` or `chapter` where needed. Mixing three looks like a template pack.

## Several titles and captions

Write a plan and render everything in one pass:

```json
[
  {"text": "Nobody talks\nabout *this*", "style": "tall", "at": 0.4, "behind": true},
  {"text": "Ana Ruiz\n*Architect, Madrid*", "style": "nameplate", "at": 5, "dur": 3},
  {"text": "*Part two*\nThe plan", "style": "chapter", "at": 12.5}
]
```

`node $T --plan plan.json --captions words.json --caption-style spoken --over video.mp4 -o out.mp4`

Captions come from `.srt`, `.vtt`, or `.json` with word times (Whisper with `--word_timestamps True`, WhisperX, Remotion captions). Word times look much better than `.srt`. If the user has no transcript and `whisper` is installed, make one. Do not let a title and a caption share the same space at the same time.

## What it decides for you

With `--over`, it looks at the footage about three times a second and picks a height where the words are readable, away from faces (faces: macOS only) and from the Reels and TikTok buttons. It switches to dark letters on bright footage and adds a soft shade when nothing else works. It prints what it did. `--x`, `--y`, `--shade` or `--set color=#ffffff` override it.

`--dur` defaults to the time a viewer needs to read it. `--behind` cuts the person out and puts the title behind them (macOS): best with `poster` and one to three short words, on a shot where the person stands clear of the background and covers less than a third of the letters.

Change any detail with `--set key=value` or the same key in the plan: `size`, `color`, `color2` (the accent), `markColor`, `font`, `tracking`, `leading`, `width`, `align`, `rotate`, `enter`, `exit`. The full list with every default is at the top of `engine/styles.js`. If the user has brand colours, set `color` and `color2`, and keep the rest of the style.
