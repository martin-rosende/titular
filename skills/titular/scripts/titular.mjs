#!/usr/bin/env node
// titular: animated video titles and captions. Needs Node 22+, Chrome and ffmpeg. No packages to install.
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import '../engine/styles.js';
import '../engine/titular.js';
import {readCaptions} from './captions.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HELP = `titular "What nobody\\n*tells you*" --style editorial

  \\n starts a new line. *Stars* mark the words to emphasise.

What to draw
  "text"               one title
  --plan file.json     many titles: [{"text", "style", "at", "dur", ...}]
  --captions file      .srt, .vtt, or .json with word times (Whisper, Remotion)
  --caption-style name one of the caption styles

Where
  (nothing)            transparent video for any editor: Premiere, Final Cut, DaVinci, CapCut
  --over video.mp4     put it on this video
  --behind             title goes behind the person (macOS, with --over)
  --size 1080x1920     frame, when there is no --over. --fps 30

How
  --style name  --at 1.5  --dur 3  --x 50  --y 42  --shade 0.4 (darkens behind the text)
  --set key=value      any style setting, for example --set size=14 --set color2=#ff5a36
  --sharp              no motion blur (about 4 times faster)
  --out file           .mov (default) .webm .mp4 .gif .png

Look first
  titular list                                      all styles and when to use them
  titular sheet "Your text" [--over video --at 2]   your words in every style, in one picture
  titular check ... (same options)                  problems only, no video`;

const die = (m) => { throw new Error(m); };
const run = (cmd, args) => { const r = spawnSync(cmd, args, {encoding: 'utf8', maxBuffer: 1 << 28}); if (r.error) die(r.error.code === 'ENOENT' ? `${cmd} is missing. Install ffmpeg first (brew install ffmpeg, apt install ffmpeg, winget install ffmpeg)` : r.error.message); return r; };

/** Folders that disappear when the program ends, however it ends. */
const temps = new Set();
function tempDir() { const d = mkdtempSync(path.join(tmpdir(), 'titular-')); temps.add(d); return d; }
function removeTemp(d) { try { rmSync(d, {recursive: true, force: true, maxRetries: 5, retryDelay: 100}); } catch { /* Windows may still hold a lock; the system clears its temp folder */ } temps.delete(d); }
process.on('exit', () => temps.forEach(removeTemp));
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(130));

function findChrome() {
  const env = (k, p) => process.env[k] && path.join(process.env[k], p);
  const found = [
    process.env.TITULAR_CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium',
    env('PROGRAMFILES', 'Google/Chrome/Application/chrome.exe'), env('PROGRAMFILES(X86)', 'Google/Chrome/Application/chrome.exe'), env('LOCALAPPDATA', 'Google/Chrome/Application/chrome.exe'), env('PROGRAMFILES(X86)', 'Microsoft/Edge/Application/msedge.exe'),
  ].find((p) => p && existsSync(p));
  return found ?? die('Chrome was not found. Install Chrome, or set TITULAR_CHROME to its path');
}

/** A private headless Chrome, driven over its own debugging pipe. */
async function openStage(W, H) {
  const profile = tempDir();
  const chrome = spawn(findChrome(), ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--force-color-profile=srgb', '--allow-file-access-from-files', '--disable-extensions', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32'});
  // Chrome's helpers are killed with it, or on Linux they write to the profile while it is being deleted.
  const close = () => { try { process.platform === 'win32' ? chrome.kill('SIGKILL') : process.kill(-chrome.pid, 'SIGKILL'); } catch { /* already closed */ } removeTemp(profile); };
  process.prependListener('exit', close);
  // A pipe and not a WebSocket: Node closes a WebSocket when a picture is bigger than 4 MB. Messages end with a zero byte.
  const [, , errors, input, output] = chrome.stdio, waiting = new Map(), events = new Map();
  let id = 0, sessionId, dead, log = '', parts = [];
  const fail = (m) => { dead ??= new Error(m); for (const w of waiting.values()) w.no(dead); waiting.clear(); };
  errors.on('data', (d) => { log = (log + d).slice(-300); });
  input.on('error', () => {}); // the exit event tells what happened
  chrome.on('error', (e) => fail(`Chrome did not start: ${e.message}`));
  chrome.on('exit', () => fail(`Chrome closed: ${log}`));
  const receive = (m) => {
    if (m.id) { const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } else if (m.method === 'Inspector.targetCrashed') fail('Chrome ran out of memory. Try a smaller --size'); else events.get(m.method)?.();
  };
  output.on('data', (d) => {
    for (let end; (end = d.indexOf(0)) >= 0; d = d.subarray(end + 1)) { receive(JSON.parse(Buffer.concat([...parts, d.subarray(0, end)]))); parts = []; }
    if (d.length) parts.push(d);
  });
  const send = (method, params = {}) => new Promise((ok, no) => {
    if (dead) return no(dead);
    const timer = setTimeout(() => fail('Chrome stopped answering'), 60000), end = (f) => (x) => { clearTimeout(timer); f(x); };
    waiting.set(++id, {ok: end(ok), no: end(no)}); input.write(`${JSON.stringify({id, method, params, sessionId})}\0`);
  });
  const {targetInfos} = await send('Target.getTargets');
  ({sessionId} = await send('Target.attachToTarget', {targetId: targetInfos.find((t) => t.type === 'page').targetId, flatten: true}));
  await send('Page.enable'); await send('Inspector.enable');
  await send('Emulation.setDeviceMetricsOverride', {width: W, height: H, deviceScaleFactor: 1, mobile: false});
  await send('Emulation.setDefaultBackgroundColorOverride', {color: {r: 0, g: 0, b: 0, a: 0}});
  const loaded = new Promise((ok) => events.set('Page.loadEventFired', ok));
  await send('Page.navigate', {url: pathToFileURL(path.join(ROOT, 'engine/stage.html')).href});
  await Promise.race([loaded, new Promise((_, no) => { setTimeout(() => no(new Error('Chrome could not open the page')), 30000).unref(); })]);
  const evaluate = async (fn, ...args) => {
    const r = await send('Runtime.evaluate', {expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true});
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async () => Buffer.from((await send('Page.captureScreenshot', {format: 'png', optimizeForSpeed: true, captureBeyondViewport: false})).data, 'base64');
  const resize = (w, h) => send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: false});
  return {evaluate, shot, resize, close: () => { process.off('exit', close); close(); }};
}

function probe(file) {
  if (!existsSync(file)) die(`${file} does not exist`);
  const r = run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]);
  const info = r.status === 0 ? JSON.parse(r.stdout) : {streams: []}, v = info.streams.find((s) => s.codec_type === 'video');
  if (!v) die(`${file} has no picture`);
  const turned = Math.abs(v.side_data_list?.find((d) => d.rotation)?.rotation ?? 0) % 180 === 90;
  const [a, b] = v.avg_frame_rate.split('/').map(Number), fps = a / b || 30;
  return {W: turned ? v.height : v.width, H: turned ? v.width : v.height, fps: Math.min(60, fps), rate: fps > 60 ? '60' : a && b ? v.avg_frame_rate : '30', dur: Number(info.format.duration) || 0, hdr: ['arib-std-b67', 'smpte2084'].includes(v.color_transfer)};
}

const frameAt = (video, t, W, H) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(Math.max(0, t)), '-i', video, '-frames:v', '1', '-vf', `scale=${W}:${H}`, '-f', 'image2pipe', '-c:v', 'mjpeg', '-q:v', '3', '-'], {maxBuffer: 1 << 28});
  return r.stdout?.length ? `data:image/jpeg;base64,${r.stdout.toString('base64')}` : null;
};

/** The video at several moments while a title is on screen, and where the faces are (macOS only). */
function glance(video, s, W, H) {
  const k = 960 / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k);
  const frames = globalThis.Titular.moments(s.dur).map((x) => frameAt(video, s.at + s.dur * x, w, h)).filter(Boolean), faces = [], tool = process.platform === 'darwin' && cutoutTool(true);
  if (tool) for (const f of frames) {
    const r = spawnSync(tool, ['faces'], {input: Buffer.from(f.split(',')[1], 'base64'), encoding: 'utf8'});
    if (r.status === 0) faces.push(...JSON.parse(r.stdout));
  }
  return {frames, faces};
}

/** Runs in the page: loads fonts, fits every title and reports what a viewer would struggle with. */
async function prepare(items, W, H, frames, faces) {
  const {Titular} = globalThis, stage = document.getElementById('stage'), notes = [], placed = [];
  globalThis.items = items.map((i) => Titular.resolve(i));
  await Titular.loadFonts(globalThis.items, '../fonts/');
  const cx = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
  // A letter the font lacks is drawn by the fallback, so it measures almost the same with and without the font. Emoji are always drawn by the system.
  const missing = (font, text) => [...new Set(text)].filter((ch) => {
    const width = (f) => { cx.font = `80px ${f}`; return cx.measureText(ch).width; };
    // Where no other font has the letter either (a bare Linux), it is drawn as the same empty box as a code that is never a letter.
    const look = (c) => { cx.font = `80px "Titular ${font}"`; cx.clearRect(0, 0, 300, 150); cx.fillText(c, 20, 100); return cx.getImageData(0, 0, 300, 150).data.join(); };
    return ch.trim() && !/\p{Extended_Pictographic}|\uFE0F|\u200D/u.test(ch) && (['monospace', 'serif'].every((f) => Math.abs(width(`"Titular ${font}", ${f}`) - width(f)) < 0.5) || look(ch) === look('\u{10FFFE}'));
  });
  for (const [i, s] of globalThis.items.entries()) {
    const name = s.captions ? 'captions' : `"${Titular.plain(s.text)}"`, k = Titular.fit(s, stage, W, H);
    if (k < 0.75 && !s.fill) notes.push(`${name}: too long for ${s.style}, shrunk to ${Math.round(k * 100)}%. Break the line, cut words or pick a condensed style (tall, runway)`);
    const words = s.captions ? s.captions.map((w) => w.t).join('') : null;
    for (const [font, text] of words ? [[s.font, words]] : [[s.font, s.text.replace(/\*[^*]*\*/g, '')], [s.font2 || s.font, (s.text.match(/\*[^*]*\*/g) ?? []).join('').replaceAll('*', '')]]) {
      const m = missing(font, text);
      if (m.length) notes.push(`${name}: ${font} has no ${m.slice(0, 6).join(' ')} so another font will draw it. Pick another style`);
    }
    if (s.captions) continue;
    if (s.scale2 < 0.5 && s.text.split('\n').some((l) => l.includes('*') && !/^\*[^*]+\*$/.test(l.trim()))) notes.push(`${name}: in ${s.style} the *marked* words are small, so put them on their own line`);
    const need = Titular.readTime(s.text);
    if (s.dur < need - 0.3) notes.push(`${name}: on screen ${s.dur}s, a viewer needs about ${need.toFixed(1)}s`);
    const pics = await Promise.all(frames[i].map((f) => Titular.look(f))), done = Titular.place(s, items[i], stage, pics, faces[i], W, H);
    if (done) placed.push(`${name}: ${done}`);
    const box = Titular.area(s, stage, W, H), [lo, hi] = Titular.SAFE.tall;
    if (box.l < -0.005 || box.t < -0.005 || box.r > 1.005 || box.b > 1.005) notes.push(`${name}: part of it is outside the frame`);
    else if (H > W * 1.6 && (box.t < lo - 0.01 || box.b > hi + 0.01)) notes.push(`${name}: the buttons and caption of Reels or TikTok may cover it. Keep it between 14% and 65% of the height`);
    if (s.contrast < 2.6) notes.push(`${name}: hard to read on this picture (contrast ${s.contrast.toFixed(1)}, aim for 3). Try another moment, --shade 0.6, or the studio style`);
  }
  stage.innerHTML = '';
  return {notes, placed};
}

/** Runs in the page: draws one instant. Returns false when nothing changed since the last call. */
function draw(t, W, H) {
  const html = globalThis.items.map((s) => globalThis.Titular.html(s, t - s.at, W, H)).join('');
  if (html === globalThis.last) return false;
  globalThis.last = html; document.getElementById('stage').innerHTML = html;
  return true;
}

const ENCODE = {
  mov: ['-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-vendor', 'apl0', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'],
  webm: ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '24', '-row-mt', '1', '-auto-alt-ref', '0'],
  mp4: ['-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart'],
};
const BT709 = 'scale=out_color_matrix=bt709:out_range=tv,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709'; // ffmpeg 6 loses the tags without setparams

const BLUR = 8; // moments drawn inside each frame while a title moves
/** Averages those moments into one frame, like a camera shutter. Alpha is multiplied in first, or the edges turn dark. */
const blend = `premultiply=inplace=1,tmix=frames=${BLUR},unpremultiply=inplace=1,select='eq(mod(n\\,${BLUR})\\,${BLUR - 1})',setpts=(N)/FRAME_RATE/TB*${BLUR}`;

/** Draws every frame and hands them to ffmpeg. A picture that did not change is not captured again. */
async function pipe(stage, ff, from, count, fps, W, H, blur) {
  let png, broken;
  ff.stdin.on('error', (e) => { broken = e; });
  for (let i = 0; i < count && !broken; i++) {
    for (let j = 0; j < (blur ? BLUR : 1); j++) {
      const t = from + (i + (blur ? (j / BLUR) * 0.5 : 0)) / fps; // the shutter is open for half of the frame
      if (await stage.evaluate(draw, t, W, H) || !png) png = await stage.shot();
      if (!ff.stdin.write(png)) await Promise.race([once(ff.stdin, 'drain'), ff.done]).catch(() => {});
    }
    if (process.stderr.isTTY && i % 10 === 0) process.stderr.write(`\r${Math.round((i / count) * 100)}%  `);
  }
  if (process.stderr.isTTY) process.stderr.write('\r      \r');
  ff.stdin.end();
}
const pngs = (rate, blur) => ['-f', 'image2pipe', '-framerate', blur ? multiply(rate) : rate, '-c:v', 'png', '-i', '-'];
const multiply = (rate) => { const [a, b] = rate.split('/'); return `${a * BLUR}${b ? `/${b}` : ''}`; };
const ffmpeg = (args) => {
  const p = spawn('ffmpeg', ['-v', 'error', '-y', ...args], {stdio: ['pipe', 'ignore', 'pipe']});
  let log = '';
  p.stderr.on('data', (d) => { log += d; });
  const done = new Promise((ok, no) => { p.on('error', no); p.on('close', (c) => (c === 0 ? ok() : no(new Error(`ffmpeg failed: ${log.trim().slice(-400)}`)))); });
  done.catch(() => {});
  return Object.assign(p, {done});
};

/** macOS only: compiles the cutout tool once and keeps it in the user's cache. */
function cutoutTool(optional) {
  if (process.platform !== 'darwin') die('--behind needs macOS. On other systems, export the .mov and mask the person in your editor');
  const src = path.join(ROOT, 'scripts/cutout.swift'), dir = path.join(homedir(), 'Library/Caches/titular');
  const bin = path.join(dir, `cutout-${createHash('sha256').update(readFileSync(src)).digest('hex').slice(0, 12)}`);
  if (!existsSync(bin)) {
    mkdirSync(dir, {recursive: true});
    const r = spawnSync('swiftc', ['-O', src, '-o', bin], {encoding: 'utf8'}); if (r.status !== 0 && optional) return null;
    if (r.status !== 0) die(`Could not build the cutout tool. Install Apple's tools with: xcode-select --install\n${(r.stderr ?? '').slice(0, 300)}`);
  }
  return bin;
}

async function main() {
  const {values: o, positionals} = parseArgs({allowPositionals: true, options: {
    plan: {type: 'string'}, captions: {type: 'string'}, 'caption-style': {type: 'string'}, style: {type: 'string'}, over: {type: 'string'}, behind: {type: 'boolean'}, size: {type: 'string'}, fps: {type: 'string'},
    at: {type: 'string'}, dur: {type: 'string'}, x: {type: 'string'}, y: {type: 'string'}, shade: {type: 'string'}, set: {type: 'string', multiple: true}, out: {type: 'string', short: 'o'}, sharp: {type: 'boolean'}, help: {type: 'boolean', short: 'h'},
  }});
  const mode = ['list', 'sheet', 'check'].includes(positionals[0]) ? positionals.shift() : 'render';
  const {Titular} = globalThis;
  if (mode === 'list') {
    const show = (set) => Object.entries(set).map(([k, s]) => `  ${k.padEnd(11)}${s.use}`).join('\n');
    return console.log(`Titles\n${show(Titular.TITLES)}\n\nCaptions\n${show(Titular.CAPTIONS)}`);
  }
  if (o.help || (mode !== 'sheet' && !positionals.length && !o.plan && !o.captions)) return console.log(HELP);

  const num = (k) => { if (o[k] === undefined) return undefined; const v = Number(o[k]); if (!Number.isFinite(v)) die(`--${k} needs a number`); return v; };
  const common = Object.fromEntries(['at', 'dur', 'x', 'y', 'shade'].map((k) => [k, num(k)]).filter(([, v]) => v !== undefined));
  for (const kv of o.set ?? []) { const [k, ...r] = kv.split('='), v = r.join('='); if (!r.length) die(`--set needs key=value, got "${kv}"`); common[k] = v === 'true' || v === 'false' ? v === 'true' : v !== '' && Number.isFinite(Number(v)) ? Number(v) : v; }
  if (o.behind) common.behind = true;

  let items = [];
  if (o.plan) { try { items = JSON.parse(readFileSync(o.plan, 'utf8')); } catch (e) { die(`${o.plan}: ${e.message}`); } if (!Array.isArray(items)) die(`${o.plan} must be a list: [{"text": "...", "style": "...", "at": 0}]`); if (o.behind) items = items.map((i) => ({behind: true, ...i})); }
  if (positionals.length) items.push({text: positionals.join(' ').replaceAll('\\n', '\n'), style: o.style, ...common});
  const {behind, ...look} = positionals.length ? {} : common; // next to a title, --y and --set belong to the title
  if (o.captions) items.push({captions: readCaptions(o.captions), ...look, ...(o['caption-style'] ? {style: o['caption-style']} : {})});
  if (mode === 'sheet' && !items.length) items.push({...common}); // no words given: each style shows its own sample
  if (!items.length) die('Nothing to draw');
  try { if (mode !== 'sheet') items.forEach((i) => Titular.resolve({...i})); } catch (e) { die(e.message); }

  const video = o.over && probe(o.over);
  const m = (o.size ?? '1080x1920').match(/^(\d+)x(\d+)$/) ?? die('--size looks like 1080x1920');
  let [W, H] = video ? [video.W, video.H] : [+m[1], +m[2]];
  W -= W % 2; H -= H % 2;
  if (Math.min(W, H) < 64 || Math.max(W, H) > 7680) die('--size must be between 64 and 7680');
  const fps = video?.fps ?? num('fps') ?? 30, rate = video?.rate ?? String(fps);
  if (!(fps > 0 && fps <= 120)) die('--fps must be between 1 and 120');

  // Compared by identity, so links and letter case cannot hide that it is the same file.
  const id = (f) => { const x = statSync(f, {bigint: true}); return `${x.dev}:${x.ino}`; };
  if (o.out && existsSync(o.out) && [o.over, o.plan, o.captions].some((f) => f && id(f) === id(o.out))) die('--out would overwrite one of the files you gave');
  if (mode === 'sheet') return sheet(items[0], W, H, o);
  const spans = items.map((i) => Titular.resolve({...i}));
  if (video) for (const s of spans) if (s.at >= video.dur) die(`A title starts at ${s.at}s but the video is ${video.dur.toFixed(1)}s long`);
  if (items.some((i) => i.behind) && !video) die('--behind needs --over');
  const stage = await openStage(W, H);
  try {
    const seen = spans.map((s) => (video && !s.captions ? glance(o.over, s, W, H) : {frames: [], faces: []}));
    const {notes, placed} = await stage.evaluate(prepare, items, W, H, seen.map((x) => x.frames), seen.map((x) => x.faces));
    for (const x of placed) console.error(`  ${x}`);
    if (video?.hdr) notes.push('This video is HDR and the result will be SDR, so colours can look flat. For the best result, export a .mov without --over and add it in your editor');
    for (const x of notes) console.error(`! ${x}`);
    if (mode === 'check') { if (!notes.length) console.log('No problems found'); process.exitCode = notes.length ? 2 : 0; return; }

    const out = o.out ?? (video ? `${path.basename(o.over, path.extname(o.over))}-titled.mp4` : 'title.mov'), ext = path.extname(out).slice(1).toLowerCase();
    if (!['mov', 'webm', 'mp4', 'gif', 'png'].includes(ext)) die(`Cannot write .${ext}. Use .mov, .webm, .mp4, .gif or .png`);
    const last = Math.max(...spans.map((s) => s.at + s.dur));
    if (ext === 'png') {
      const s = spans[0], moment = s.at + (s.captions ? s.captions[0].a + 0.3 : s.dur * 0.6);
      await stage.evaluate(draw, moment, W, H);
      if (video) await stage.evaluate((f) => { document.body.style.background = `url(${f}) 0 0/100% 100%`; }, frameAt(o.over, moment, W, H));
      writeFileSync(out, await stage.shot());
    } else if (video) await burn(stage, o.over, video, items, spans, {W, H, fps, rate, out, last, ext, sharp: o.sharp});
    else {
      const blur = !o.sharp && spans.some((s) => !s.captions), pre = blur ? `[0]${blend},fps=${fps}[in];[in]` : '[0]';
      const ff = ffmpeg([...pngs(rate, blur), ...(ext === 'gif'
        ? ['-filter_complex', `${pre}fps=${Math.min(fps, 25)},scale='min(540,iw)':-2:flags=lanczos,split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=dither=none:alpha_threshold=128`]
        : ext === 'mp4' ? ['-filter_complex', `color=black:s=${W}x${H}:r=${fps}[k];${blur ? `[0]${blend},fps=${fps}[in]` : '[0]null[in]'};[k][in]overlay=shortest=1:format=auto,${BT709}`, ...ENCODE.mp4] : ['-filter_complex', `${pre}${BT709}`, ...ENCODE[ext]]), out]);
      await pipe(stage, ff, 0, Math.ceil(last * fps), fps, W, H, blur);
      await ff.done;
    }
    console.log(`${out}  ${W}x${H}${ext === 'png' ? '' : `  ${(video?.dur ?? last).toFixed(1)}s`}  ${(statSync(out).size / 1e6).toFixed(1)} MB`);
  } finally { stage.close(); }
}

/** Puts the titles on a video. Titles with "behind" go first, then the person, then the rest. */
async function burn(stage, file, video, items, spans, {W, H, fps, rate, out, last, ext, sharp}) {
  if (ext === 'gif') die('With --over, write .mp4, .mov or .webm');
  const end = Math.min(last, video.dur), tmp = tempDir();
  try {
    const layer = async (pick, name) => {
      const at = Math.min(...pick.map((i) => spans[i].at)), to = Math.min(end, Math.max(...pick.map((i) => spans[i].at + spans[i].dur)));
      const f = path.join(tmp, name);
      const from = Math.round(at * fps) / fps;
      await stage.evaluate((keep) => { globalThis.all ??= globalThis.items; globalThis.items = globalThis.all.filter((_, i) => keep.includes(i)); globalThis.last = null; }, pick);
      const blur = !sharp && pick.some((i) => !spans[i].captions);
      const ff = ffmpeg([...pngs(rate, blur), ...(blur ? ['-vf', `${blend},fps=${rate}`] : []), '-c:v', 'qtrle', '-pix_fmt', 'argb', f]);
      await pipe(stage, ff, from, Math.max(1, Math.round((to - from) * fps)), fps, W, H, blur);
      await ff.done;
      return {f, from, to};
    };
    const idx = spans.map((_, i) => i), back = idx.filter((i) => items[i].behind), front = idx.filter((i) => !items[i].behind);
    const inputs = ['-i', file], filters = [`[0:v]fps=${rate},scale=${W}:${H},setsar=1,format=yuv420p[v0]`];
    let v = 'v0', k = 1;
    const add = (l, extra = []) => { inputs.push('-itsoffset', String(l.from), ...extra, '-i', l.f); filters.push(`[${v}][${k}:v]overlay=eof_action=pass:format=auto[v${k}]`); v = `v${k++}`; };
    if (back.length) {
      const tool = cutoutTool(), l = await layer(back, 'back.mov');
      add(l);
      const cut = path.join(tmp, 'cut.mov');
      // The person is cut out from the same constant-rate frames the titles use, so the two never drift apart.
      const cfr = path.join(tmp, 'cfr.mov');
      const a = run('ffmpeg', ['-v', 'error', '-y', '-ss', String(l.from), '-i', file, '-t', String(l.to - l.from), '-an', '-vf', `fps=${rate},scale=${W}:${H},setsar=1`, '-c:v', 'libx264', '-crf', '8', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', cfr]);
      if (a.status !== 0) die(a.stderr.slice(-300));
      const ff = ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', rate, '-i', '-', '-c:v', 'qtrle', '-pix_fmt', 'argb', cut]);
      const sw = spawn(tool, [cfr, String(W), String(H)], {stdio: ['ignore', 'pipe', 'pipe']});
      let log = '';
      sw.stderr.on('data', (d) => { log += d; });
      sw.stdout.pipe(ff.stdin);
      const code = await new Promise((ok) => sw.on('close', ok));
      await ff.done;
      if (code !== 0) die(log.trim() || 'The person could not be cut out');
      add({f: cut, from: l.from});
    }
    if (front.length) add(await layer(front, 'front.mov'));
    const ff = ffmpeg([...inputs, '-filter_complex', filters.join(';'), '-map', `[${v}]`, '-map', '0:a?', ...(ext === 'webm' ? ['-c:a', 'libopus'] : ['-c:a', 'copy']), ...ENCODE[ext], out]);
    ff.stdin.end();
    await ff.done;
  } finally { removeTemp(tmp); }
}

/** One picture with the same words in every style. */
async function sheet(item, W, H, o) {
  const captions = !!item.captions, set = captions ? globalThis.Titular.CAPTIONS : globalThis.Titular.TITLES, names = Object.keys(set);
  const cols = W > H ? 4 : 5, w = W > H ? 480 : 324, h = Math.round((w * H) / W), rows = Math.ceil(names.length / cols), gap = 12;
  const stage = await openStage(cols * w + (cols + 1) * gap, rows * (h + 34) + gap);
  try {
    const at = item.at ?? 0, frame = o.over ? frameAt(o.over, at + 1, w * 2, h * 2) : null, {frames, faces} = o.over && !captions ? glance(o.over, {at, dur: item.dur ?? 2.5}, W, H) : {frames: [], faces: []};
    await stage.evaluate(async (item, names, {w, h, W, H, frame, frames, faces, gap, cols}) => {
      const {Titular} = globalThis, stage = document.getElementById('stage');
      document.body.style.background = '#0c0c0d';
      stage.style.cssText = `position:static;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:${gap}px;padding:${gap}px;width:auto;height:auto;overflow:visible`;
      const items = names.map((style) => Titular.resolve({text: Titular.TITLES[style]?.sample, ...item, style}));
      await Titular.loadFonts(items, '../fonts/');
      const pics = await Promise.all(frames.map((f) => Titular.look(f)));
      for (const s of items) {
        const cell = document.createElement('div');
        cell.innerHTML = `<div style="position:relative;overflow:hidden;width:${w}px;height:${h}px;border-radius:8px;background:${frame ? `url(${frame}) 0 0/100% 100%` : '#1d1d20'}"><div style="position:absolute;width:${W}px;height:${H}px;transform:scale(${w / W});transform-origin:0 0"></div></div><p style="margin:6px 2px 0;font:500 13px/16px 'Titular Inter Tight';color:#bbb">${s.style}</p>`;
        stage.append(cell);
        const el = cell.firstChild.firstChild;
        Titular.fit(s, el, W, H);
        Titular.place(s, item, el, pics, faces, W, H);
        el.innerHTML = Titular.html(s, s.captions ? (s.captions[0].a + s.captions[Math.min(1, s.captions.length - 1)].b) / 2 : s.dur * 0.6, W, H);
      }
    }, item, names, {w, h, W, H, frame, frames, faces, gap, cols});
    const out = o.out ?? 'sheet.png';
    writeFileSync(out, await stage.shot());
    console.log(out);
  } finally { stage.close(); }
}

main().catch((e) => { console.error(`titular: ${e.message}`); process.exitCode = 1; });
