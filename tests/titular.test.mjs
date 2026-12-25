import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import test, {after} from 'node:test';
import '../skills/titular/engine/styles.js';
import '../skills/titular/engine/titular.js';
import {parseCaptions} from '../skills/titular/scripts/captions.mjs';

const {Titular} = globalThis, ROOT = path.join(import.meta.dirname, '..'), dir = mkdtempSync(path.join(tmpdir(), 'titular test ')); // the space is on purpose
after(() => rmSync(dir, {recursive: true, force: true}));
const cli = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'skills/titular/scripts/titular.mjs'), ...args], {cwd: dir, encoding: 'utf8'});
const ff = (...args) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], {cwd: dir, maxBuffer: 1 << 28}); assert.equal(r.status, 0, String(r.stderr)); return r.stdout; };
const facts = (f) => JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-of', 'json', f], {cwd: dir, encoding: 'utf8'}).stdout).streams;
/** One frame as RGBA bytes. */
const pixels = (f, at, extra = 'null') => ff('-ss', String(at), '-i', f, '-frames:v', '1', '-vf', extra, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-');

const darkest = (f, at) => pixels(f, at).reduce((a, b) => Math.min(a, b), 255);

test('every style uses fonts that are in the folder', () => {
  for (const s of [...Object.values(Titular.TITLES), ...Object.values(Titular.CAPTIONS)]) for (const f of [s.font, s.font2].filter(Boolean)) assert.ok(existsSync(path.join(ROOT, 'skills/titular/fonts', Titular.FONTS[f])), f);
});

test('a wrong style, setting, font or time is refused with a clear message', () => {
  assert.throws(() => Titular.resolve({text: 'a', style: 'nope'}), /Unknown title style "nope"/);
  assert.throws(() => Titular.resolve({text: 'a', colour: '#fff'}), /Unknown setting "colour"/);
  assert.throws(() => Titular.resolve({text: 'a', font: 'Arial'}), /Unknown font/);
  assert.throws(() => Titular.resolve({text: '  '}), /needs text/);
  assert.throws(() => Titular.resolve({text: 'a', dur: -1}), /positive/);
  assert.throws(() => Titular.resolve({text: 'a', at: '10'}), /"at" needs a number/);
  assert.throws(() => Titular.resolve({text: 'a', dur: Infinity}), /"dur" needs a number/);
  assert.throws(() => Titular.resolve({text: 'a', markColor: 'red"><img src=x onerror=1>'}), /needs a colour/);
  assert.throws(() => Titular.resolve({text: 'a', mark: '"><script>'}), /"mark" is one of/);
  assert.throws(() => Titular.resolve({captions: [], enter: 'x'}), /"enter" is one of/);
  for (const style of Object.keys(Titular.TITLES)) { const {use, sample, ...all} = Titular.TITLES[style]; Titular.resolve({text: 'a', ...all}); }
  for (const style of Object.keys(Titular.CAPTIONS)) { const {use, ...all} = Titular.CAPTIONS[style]; Titular.resolve({captions: [], ...all}); }
  assert.throws(() => Titular.resolve({text: 'a', style: 'toString'}), /Unknown title style/);
});

test('text cannot add markup, and long titles stay longer', () => {
  const s = Titular.resolve({text: '<img src=x> & *"co"*'});
  assert.ok(!Titular.html(s, 1, 1080, 1920).includes('<img'));
  assert.ok(Titular.readTime('A much longer title that needs time') > Titular.readTime('Short'));
});

test('captions: srt, vtt, whisper, remotion and missing times', () => {
  const srt = parseCaptions('1\r\n00:00:01,000 --> 00:00:02,000\r\nHello <i>big</i> world\r\n');
  assert.deepEqual(srt.map((w) => w.t), ['Hello', 'big', 'world']);
  assert.equal(srt[0].a, 1); assert.ok(Math.abs(srt[2].b - 2) < 1e-9);
  assert.equal(parseCaptions('WEBVTT\n\n00:01.500 --> 00:02.000 align:start\nHi').at(0).a, 1.5);
  assert.deepEqual(parseCaptions('{"segments":[{"start":0,"end":1,"text":" Hi 5","words":[{"word":" Hi","start":0,"end":0.4},{"word":" 5"}]}]}'), [{t: 'Hi', a: 0, b: 0.4}, {t: '5', a: 0.4, b: 0.7}]);
  assert.deepEqual(parseCaptions('[{"text":" Hi","startMs":0,"endMs":500}]'), [{t: 'Hi', a: 0, b: 0.5}]);
  assert.deepEqual(parseCaptions('[{"word":"I","start":0,"end":0.2},{"word":"42"},{"word":"times","start":0.6,"end":1}]').map((w) => [w.t, +w.a.toFixed(6), w.b === undefined ? w.b : +w.b.toFixed(6)]), [['I', 0, 0.2], ['42', 0.2, 0.6], ['times', 0.6, 1]]);
  assert.throws(() => parseCaptions('nothing here'), /no captions found/);
});

test('no caption line is left with one lonely word', () => {
  const words = 'I stopped fixing my mornings,'.split(' ').map((t, i) => ({t, a: i, b: i + 1})), s = Titular.resolve({captions: words});
  Titular.html(s, 0.5, 1080, 1920);
  assert.deepEqual(s.lines.map((l) => l.ws.length), [3, 2]);
});

test('words from two subtitles do not share a line, unless each subtitle is one word', () => {
  const lines = (srt) => { const s = Titular.resolve({captions: parseCaptions(srt)}); Titular.html(s, 0.1, 1080, 1920); return s.lines.map((l) => l.ws.map((w) => w.t).join(' ')); };
  assert.deepEqual(lines('00:00.000 --> 00:01.000\nin the file\n\n00:01.100 --> 00:02.000\nwith captions'), ['in the file', 'with captions']);
  assert.deepEqual(lines('00:00.000 --> 00:00.500\nin\n\n00:00.500 --> 00:01.000\nthe'), ['in the']);
});

test('--y and --set change captions', () => {
  writeFileSync(path.join(dir, 'y.srt'), '1\n00:00:00,000 --> 00:00:01,000\nHello there\n');
  const shot = (...a) => { const r = cli('--captions', 'y.srt', '--size', '200x360', ...a, '-o', 'y.png'); assert.equal(r.status, 0, r.stderr); return readFileSync(path.join(dir, 'y.png')); };
  const plain = shot();
  assert.notDeepEqual(shot('--y', '30'), plain); assert.notDeepEqual(shot('--set', 'size=12'), plain);
  assert.match(cli('--captions', 'y.srt', '--x', '20', '-o', 'y.png').stderr, /Unknown setting "x"/);
});

test('renders a transparent video with the right length, and it ends empty', () => {
  const r = cli('Hello\n*world*', '--size', '360x640', '--fps', '25', '--dur', '2', '-o', 'a b.mov');
  assert.equal(r.status, 0, r.stderr);
  const [v] = facts('a b.mov');
  assert.equal(v.nb_read_frames, '50'); assert.match(v.pix_fmt, /yuva/); assert.equal(v.color_space, 'bt709');
  const alpha = (t) => { const p = pixels('a b.mov', t); let n = 0; for (let i = 3; i < p.length; i += 4) if (p[i] > 200) n++; return n / (p.length / 4); };
  assert.equal(pixels('a b.mov', 1)[3], 0, 'the corner is transparent');
  assert.ok(alpha(1) > 0.01, 'there are letters'); assert.ok(alpha(0) < 0.002 && alpha(1.96) < 0.01, 'it starts and ends empty');
});

test('puts a title on a phone video, keeps sound, size and length, and uses dark ink on white', () => {
  ff('-f', 'lavfi', '-i', 'color=white:s=640x360:r=30:d=3', '-f', 'lavfi', '-i', 'sine=d=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', 'flat.mp4');
  ff('-display_rotation', '90', '-i', 'flat.mp4', '-c', 'copy', 'phone.mp4');
  const r = cli('Hello\n*world*', '--over', 'phone.mp4', '--at', '0.5', '--dur', '2', '-o', 'out.mp4');
  assert.equal(r.status, 0, r.stderr); assert.match(r.stderr, /dark ink/);
  const [v, a] = facts('out.mp4');
  assert.deepEqual([v.width, v.height, v.nb_read_frames, a.codec_type], [360, 640, '90', 'audio']);
  assert.ok(darkest('out.mp4', 1.5) < 60, 'dark letters'); assert.ok(darkest('out.mp4', 0.2) > 230, 'nothing before it starts'); assert.ok(darkest('out.mp4', 2.8) > 230, 'nothing after it ends');
});

test('moves a title away from a bright area', () => {
  ff('-f', 'lavfi', '-i', 'color=black:s=360x640:r=10:d=3', '-vf', 'drawbox=y=180:h=160:w=iw:c=white:t=fill', '-pix_fmt', 'yuv420p', 'band.mp4');
  const r = cli('check', 'Hello *you*', '--style', 'clean', '--over', 'band.mp4');
  assert.equal(r.status, 0, r.stderr + r.stdout); assert.match(r.stderr, /moved to y (5|6)\d/);
});

test('warns about letters the font lacks, not about accents or emoji', () => {
  assert.match(cli('check', '你好', '--style', 'clean').stderr, /has no 你 好/);
  for (const style of Object.keys(Titular.TITLES)) assert.doesNotMatch(cli('check', 'Año *más* 🎉', '--dur', '4', '--style', style).stderr, /has no/, style);
});

test('captions and a plan together, and other formats', () => {
  writeFileSync(path.join(dir, 'c.srt'), '1\n00:00:00,000 --> 00:00:01,000\nHello there\n');
  writeFileSync(path.join(dir, 'p.json'), '[{"text":"One","style":"block","at":0,"dur":2}]');
  for (const ext of ['webm', 'mp4', 'gif', 'png']) { const r = cli('--plan', 'p.json', '--captions', 'c.srt', '--size', '200x360', '--fps', '10', '--sharp', '-o', `x.${ext}`); assert.equal(r.status, 0, ext + r.stderr); assert.ok(readFileSync(path.join(dir, `x.${ext}`)).length > 500); }
});

test('a very detailed 4K picture is not too big for Chrome to hand over', () => {
  ff('-f', 'lavfi', '-i', 'color=gray:s=3840x2160:r=10:d=1,noise=alls=60:allf=t', '-pix_fmt', 'yuv420p', 'noise.mp4');
  const r = cli('Hi', '--over', 'noise.mp4', '--dur', '1', '-o', 'noise.png');
  assert.equal(r.status, 0, r.stderr); assert.ok(readFileSync(path.join(dir, 'noise.png')).length > 5e6);
});

test('stops before doing damage or wasting time', () => {
  symlinkSync('flat.mp4', path.join(dir, 'link.mp4'));
  const before = readFileSync(path.join(dir, 'flat.mp4')).length;
  for (const args of [['Hi', '-o', 'flat.mp4'], ['Hi', '-o', 'link.mp4'], ['sheet', 'Hi', '-o', 'flat.mp4']]) { const r = cli(...args, '--over', 'flat.mp4'); assert.match(r.stderr, /would overwrite/); assert.equal(r.status, 1); }
  assert.equal(readFileSync(path.join(dir, 'flat.mp4')).length, before);
  assert.match(cli('Hi', '--over', 'flat.mp4', '--at', '9').stderr, /the video is 3.0s long/);
  assert.match(cli('Hi', '--over', 'none.mp4').stderr, /does not exist/);
  assert.match(cli('Hi', '-o', 'x.avi').stderr, /Cannot write .avi/);
  assert.match(cli('Hi', '--at', 'soon').stderr, /needs a number/);
});

test('stopping it halfway closes Chrome and removes its files', {skip: process.platform === 'win32'}, async () => {
  const mine = mkdtempSync(path.join(dir, 'tmp'));
  const p = spawn(process.execPath, [path.join(ROOT, 'skills/titular/scripts/titular.mjs'), 'Hello', '--dur', '20', '-o', 'never.mov'], {cwd: dir, env: {...process.env, TMPDIR: mine}});
  while (!readdirSync(mine).some((f) => f.startsWith('titular-'))) await sleep(50);
  await sleep(1500); p.kill('SIGINT'); await once(p, 'close'); await sleep(300);
  assert.equal(spawnSync('pgrep', ['-f', mine], {encoding: 'utf8'}).stdout, '');
  assert.deepEqual(readdirSync(mine).filter((f) => f.startsWith('titular-')), []);
});

test('behind: refuses cleanly when there is no person, and leaves no temporary files', {skip: process.platform !== 'darwin'}, () => {
  const mine = mkdtempSync(path.join(dir, 'tmp'));
  writeFileSync(path.join(dir, 'b.json'), '[{"text":"Hi","dur":1}]');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'skills/titular/scripts/titular.mjs'), '--plan', 'b.json', '--behind', '--sharp', '--over', 'flat.mp4', '-o', 'n.mp4'], {cwd: dir, encoding: 'utf8', env: {...process.env, TMPDIR: mine}});
  assert.equal(r.status, 1); assert.match(r.stderr, /No person found/);
  assert.deepEqual(readdirSync(mine).filter((f) => f.startsWith('titular-')), []);
});
