# titular

**Video titles that look designed.** A skill for Claude Code, Codex, Cursor and other agents. It also works as a plain command.

![A title lands behind a dancer, splits into layers, then a title finds a place away from a face](docs/film.webp)

[Watch the full film](https://github.com/martin-rosende/titular/releases/download/v0.1.0/titular-film.mp4) (38 seconds, with sound). titular drew every title in it.

```bash
npx skills add martin-rosende/titular
```

In Claude Code you can also use `/plugin install titular --marketplace martin-rosende/titular`.

Then ask your agent:

> Put a title on dance.mp4: "Move like this". Make it go behind the dancer.

![Eight clips with titles made by titular](docs/reel.webp)

Each title above is one command. titular chose where it sits and whether the letters are light or dark.

## Why

Ask an agent for text on a video and you usually get a plain white line in the middle, often over someone's face. titular works on the three things that make that look cheap:

- **Type.** 22 title styles and 12 caption styles, each with its own font pairing, spacing and movement.
- **Place.** It looks at your footage and finds a spot where the words can be read, away from faces and from the Reels and TikTok buttons. On bright footage the letters turn dark.
- **Motion.** Real motion blur, and lines that leave as carefully as they arrive.

## See your words in every style

```bash
titular sheet 'The sea\n*was awake*' --over beach.mp4
```

![The same words in 22 styles over the same clip](docs/sheet.jpg)

Or open `index.html` through a local server (`python3 -m http.server`) and type: all 22 move live.

## Use it

`titular` below is short for `node <skill folder>/scripts/titular.mjs`. `\n` starts a new line and `*stars*` mark the words to emphasise.

```bash
# On your video
titular 'What nobody\n*tells you*' --style editorial --over talk.mp4 --at 1.5 -o out.mp4

# Behind the person (macOS)
titular '*Run*' --style poster --over track.mp4 --behind -o out.mp4

# Transparent .mov for Premiere, Final Cut, DaVinci or CapCut
titular 'Ana Ruiz\n*Architect, Madrid*' --style nameplate --size 1920x1080 -o ana.mov

# Captions from Whisper, .srt or .vtt
titular --captions words.json --caption-style chip --over talk.mp4 -o out.mp4

# Many titles in one pass
titular --plan plan.json --over talk.mp4 -o out.mp4
```

Every colour, size, font and movement can be changed: `--set color2=#ff5a36 --set size=14`. Styles are plain data in [`styles.js`](skills/titular/engine/styles.js), so adding your own takes one line.

## What you need

Node 22 or later, Chrome (or Edge, Brave, Chromium) and ffmpeg. No npm packages, no account, no API key. Your video never leaves your computer.

## Limits

- Titles behind a person and face detection use Apple's Vision framework, so they need macOS and Apple's command line tools. Everything else is tested on macOS and Linux. Windows should work but has not been tested yet.
- The cutout is good, not perfect: fast hands and loose hair can show a thin edge.
- HDR video comes out as SDR. For HDR projects, export the transparent `.mov` and add it in your editor.
- The fonts cover Latin alphabets. Other scripts fall back to a system font, and titular warns you.

## How it works

A small engine draws the title as HTML for an exact moment in time, with no clock, so the same command gives the same video. Chrome captures the frames, eight moments per frame are averaged for motion blur, and ffmpeg writes the file. To place a title, it looks at the footage about three times a second, scores every height for contrast, clutter and faces, and keeps the best one.

```bash
node --test tests/*.test.mjs
```

## Credits

Code: MIT. Fonts: SIL Open Font License, with each licence next to the [fonts](skills/titular/fonts). Demo footage: [Mixkit](https://mixkit.co/license/), free licence. Built with AI help.
