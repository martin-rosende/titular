// Draws a title or a caption at an exact time. No clock and no CSS animation, so every frame can be repeated.
(() => {
  const {FONTS, TITLE, TITLES, CAPTION, CAPTIONS} = globalThis.TitularStyles;

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const out3 = (x) => 1 - (1 - clamp(x)) ** 3;
  const out5 = (x) => 1 - (1 - clamp(x)) ** 5;
  const inOut = (x) => { const t = clamp(x); return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; };
  const in3 = (x) => clamp(x) ** 3;
  const back = (x) => { const t = clamp(x); return t === 0 || t === 1 ? t : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; };
  const n = (x) => +x.toFixed(4);
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
  const css = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}:${v}`).join(';');
  const family = (f) => `'Titular ${f}','Titular Inter Tight',sans-serif`;
  const CASE = {upper: 'uppercase', lower: 'lowercase', none: 'none', same: undefined};

  /** Lines of words. *Marked words* are strong. */
  function parse(text) {
    let strong = false;
    return text.split('\n').map((line) => line.split(/\s+/).filter(Boolean).map((w) => {
      if (w.startsWith('*') && w.length > 1) { strong = true; w = w.slice(1); }
      const closes = /\*[.,;:!?…]*$/.test(w), word = {t: w.replace('*', ''), strong};
      if (closes) strong = false;
      return word;
    }));
  }
  const plain = (text) => parse(text).flat().map((w) => w.t).join(' ');

  /** Seconds a viewer needs: time to notice it, plus reading at 15 characters per second. */
  const readTime = (text) => n(Math.max(1.8, 1 + plain(text).length / 15));

  /** When to look at the footage behind a title: about three times a second, because people move. From 0 to 1. */
  const moments = (dur) => { const k = clamp(Math.ceil(dur * 3), 3, 10); return Array.from({length: k}, (_, i) => (i + 0.5) / k); };

  function mark(s, q, seed) {
    if (s.mark === 'none' || q <= 0) return '';
    const c = s.markColor, base = 'position:absolute;z-index:-1;';
    if (s.mark === 'marker') return `<i style="${base}left:-.1em;right:-.1em;top:14%;bottom:8%;background:${c};border-radius:.05em;transform:scaleX(${n(q)});transform-origin:left"></i>`;
    if (s.mark === 'label') return `<i style="${base}left:-.22em;right:-.22em;top:2%;bottom:0;background:${c};transform:rotate(-2deg) scale(${n(0.9 + 0.1 * q)})"></i>`;
    if (s.mark === 'underline') return `<i style="${base}left:-.04em;right:-.12em;bottom:-.04em;height:.045em;background:${c};transform:scaleX(${n(q)});transform-origin:left"></i>`;
    // Hand-drawn marks. pathLength=1 lets the pen draw them with a dash.
    const circle = s.mark === 'circle';
    const d = circle
      ? ['M12 58C2 18 60 2 108 6C170 10 200 28 194 56C188 92 110 98 62 94C22 90 4 74 16 44C26 22 70 8 118 12', 'M100 6C40 2 4 26 8 56C12 90 84 98 128 94C182 88 204 62 188 34C172 8 112 0 74 12'][seed % 2]
      : ['M4 40C50 22 130 14 196 26C150 28 92 36 60 52', 'M3 34C40 22 70 46 104 32C138 18 166 40 197 26'][seed % 2];
    const place = circle ? 'left:-.36em;top:-.14em;width:calc(100% + .72em);height:calc(100% + .34em)' : 'left:-.04em;bottom:-.2em;width:calc(100% + .08em);height:.36em';
    // Non-scaling strokes ignore pathLength, so the drawing is revealed with a mask instead of a dash.
    const reveal = circle ? (q < 1 ? `mask-image:conic-gradient(from -70deg,#000 ${n(q * 360)}deg,transparent 0)` : '') : `clip-path:inset(-60% ${n((1 - q) * 100)}% -60% -10%)`;
    return `<svg viewBox="0 0 200 ${circle ? 100 : 60}" preserveAspectRatio="none" style="${base}overflow:visible;${place};${reveal}"><path d="${d}" fill="none" stroke="${c}" stroke-width=".075em" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }

  function titleHTML(s, t, W, H) {
    const u = Math.min(W, H) / 100, size = s.size * (s.fit ?? 1) * u, e = s.enter, left = s.dur - t;
    const lines = parse(s.text);
    const split = e === 'type' || e === 'flex';
    const pieces = lines.flat().reduce((k, w) => k + (split ? [...w.t].length : 1), 0);
    const step = Math.min({words: 0.09, cut: 0.09, type: 0.04, flex: 0.03}[e] ?? 0, (s.dur * 0.4) / Math.max(1, pieces));
    const k = t / Math.min(e === 'pop' ? 0.5 : 0.7, s.dur * 0.35);
    const exitFor = Math.min(s.exit === 'mask' || s.exit === 'flex' ? 0.5 : 0.35, s.dur * 0.25);
    const o = s.exit === 'none' ? 0 : clamp(1 - left / exitFor); // 0 while on screen, 1 when gone

    const block = {}, wrap = {};
    if (e === 'fade') block.opacity = n(out3(k));
    if (e === 'rise') { block.opacity = n(clamp(k * 2)); block.transform = `translateY(${n((1 - out5(k)) * 0.7)}em)`; }
    if (e === 'pop') { block.opacity = n(clamp(k * 4)); block.transform = `scale(${n(0.4 + 0.6 * back(k))})`; }
    if (e === 'blur' && k < 1) { block.opacity = n(out3(k)); block.filter = `blur(${n((1 - out3(k)) * 0.35)}em)`; }
    if (e === 'wipe') block['clip-path'] = `inset(-30% ${n((1 - inOut(t / Math.min(0.9, s.dur * 0.4))) * 108 - 8)}% -30% -8%)`;
    const track = e === 'track' ? (1 - out3(t / Math.min(1.8, s.dur * 0.6))) * 0.16 : 0;
    if (e === 'track' && k < 1) { block.opacity = n(out3(k)); block.filter = `blur(${n((1 - out3(k)) * 0.12)}em)`; }
    if (o > 0 && !['mask', 'flex', 'echo'].includes(s.exit)) { wrap.opacity = n(1 - o); if (s.exit === 'blur') wrap.filter = `blur(${n(out3(o) * size * 0.3)}px)`; }

    let i = 0, lineNo = 0, col = 0;
    const word = (w) => {
      const bits = (split ? [...w.t] : [w.t]).map((ch) => {
        const at = i++ * step, st = {display: 'inline-block', 'white-space': 'pre'};
        if (e === 'cut' || e === 'type') { if (!s.box && t < at) st.opacity = 0; }
        if (e === 'mask' || s.exit === 'mask') {
          const y = (1 - (e === 'mask' ? out5((t - lineNo * 0.09 - col * 0.045) / 0.8) : 1)) * 1.6 - (s.exit === 'mask' ? in3((o * exitFor - lineNo * 0.04) / (exitFor - 0.04 * lines.length)) : 0) * 1.6;
          if (Math.abs(y) > 0.002) st.transform = `translateY(${n(y)}em) rotate(${n(y * 3)}deg)`;
        }
        if (e === 'words') { const q = (t - at) / 0.45; if (q < 1) { st.opacity = n(clamp(q * 2)); st.transform = `translateY(${n((1 - out5(q)) * 0.45)}em)`; st.filter = `blur(${n((1 - out3(q)) * 0.1)}em)`; } }
        if (e === 'flex') {
          const q = back((t - at) / 0.6), gone = in3((o * exitFor - at * 0.35) / (exitFor * 0.65)), g = q * (1 - gone);
          st['font-variation-settings'] = `'wght' ${n(200 + (s.weight - 200) * clamp(g, 0, 1.1))},'wdth' ${n(75 + 25 * clamp(g))}`;
          st.opacity = n(clamp((t - at) / 0.12) * (1 - gone)); st.transform = `scaleY(${n(0.3 + 0.7 * g)})`; st['transform-origin'] = '50% 80%';
        }
        return `<span style="${css(st)}">${esc(ch)}</span>`;
      }).join('');
      col++;
      return `<span class="w" style="display:inline-block;white-space:nowrap">${bits}</span>`;
    };

    const strong = (ws, l, k, alone) => {
      const first = i, chars = ws.reduce((a, w) => a + w.t.length, 0);
      const html = ws.map(word).join(' ');
      const starts = s.box ? l * 0.14 : e === 'cut' || e === 'words' ? first * step : 0.1;
      const st = {
        position: 'relative', isolation: 'isolate', display: 'inline-block', 'max-width': '100%', color: s.color2,
        margin: {label: '0 .26em', marker: '0 .1em'}[s.mark], 'white-space': chars < 18 ? 'nowrap' : undefined, ...(alone ? {} : {'font-size': `${s.scale2}em`, 'line-height': n(s.leading / Math.max(1, s.scale2))}),
        'text-transform': CASE[s.case2], 'text-shadow': s.glow ? `0 0 .18em ${s.color2}${hex(s.glow * 0.75)},0 0 .5em ${s.color2}${hex(s.glow * 0.45)}` : undefined,
        ...(s.font2 ? {'font-family': family(s.font2), 'font-weight': s.weight2} : {}), ...(s.tracking2 !== null || track ? {'letter-spacing': `${n((s.tracking2 ?? s.tracking) + track)}em`} : {}),
      };
      return `<span class="tw strong" style="${css(st)}">${mark(s, out3((t - starts - (s.mark === 'marker' || s.mark === 'label' ? -0.1 : 0.22)) / 0.34), k + chars)}${html}</span>`;
    };

    const body = lines.map((line, l) => {
      lineNo = l; col = 0;
      // A line made only of marked words is a line of its own size, so it does not inherit the gap of the bigger font.
      const alone = !s.box && line.length > 0 && line.every((w) => w.strong), rowSize = `font-size:${n((alone ? s.scale2 : 1) * (s.rows?.[l] ?? 1))}em`;
      const runs = [];
      for (const w of line) runs.at(-1)?.strong === w.strong ? runs.at(-1).ws.push(w) : runs.push({strong: w.strong, ws: [w]});
      let html = runs.map((r, k) => (r.strong ? strong(r.ws, l, k, alone) : `<span class="tw">${r.ws.map(word).join(' ')}</span>`)).join(' ');
      if (s.box) {
        const outQ = s.exit === 'mask' ? in3((o * exitFor - l * 0.05) / (exitFor - 0.05 * lines.length)) : 0, open = e === 'cut' ? out5((t - l * 0.14) / 0.3) : 1;
        html = `<span style="background:${s.box};padding:${n(s.boxPad * 0.55)}em ${s.boxPad}em;border-radius:${s.boxRadius}em;box-decoration-break:clone;-webkit-box-decoration-break:clone;clip-path:inset(-5% ${n((1 - open) * 100)}% -5% ${n(outQ * 100)}%)">${html}</span>`;
        return `<div>${html}</div>`;
      }
      // Padding and an equal negative margin keep accents and descenders inside the curtain, which only exists while something moves.
      const curtain = (e === 'mask' && t < 0.9 + l * 0.09 + line.length * 0.045) || (s.exit === 'mask' && o > 0);
      return `<div style="${rowSize};min-height:${s.leading}em;${curtain ? 'overflow:hidden;' : ''}padding:.2em .2em;margin:-.2em -.2em">${html}</div>`;
    }).join('');

    Object.assign(block, {
      display: 'grid', // stops the rows' negative margins from collapsing into each other
      'white-space': s.nowrap ? 'nowrap' : undefined,
      'font-family': family(s.font), 'font-weight': s.weight, 'font-size': `${n(size)}px`, 'line-height': s.leading, 'letter-spacing': `${n(s.tracking + track)}em`,
      'word-spacing': s.tracking < 0 ? `${n(-s.tracking * 1.6)}em` : undefined, color: s.color, 'text-transform': CASE[s.case], 'text-wrap': s.nowrap ? undefined : 'balance',
      'text-shadow': s.shadow ? `0 .04em .22em rgba(0,0,0,${s.shadow})` : undefined,
    });
    const seen = Math.min(clamp(t / 0.5), 1 - o);
    const mid = W > H ? s.yWide : s.y, reach = (size * lines.length * (s.fill ? 170 : 110)) / H; // the shade fades out well past the text
    const shade = s.shade ? `<div style="position:absolute;inset:0;opacity:${n(seen)};background:linear-gradient(transparent ${n(mid - reach)}%,rgba(0,0,0,${s.shade}) ${n(mid - reach * 0.4)}%,rgba(0,0,0,${s.shade}) ${n(mid + reach * 0.4)}%,transparent ${n(mid + reach)}%)"></div>` : '';
    if (s.echo) {
      const q = e === 'echo' ? out5((t - 0.12) / 0.9) : 1, gone = in3(o);
      if (e === 'echo') { block.opacity = n(clamp(t / 0.1)); block.transform = `scale(${n(1 + 0.12 * (1 - out5(t / 0.5)))})`; }
      const each = lines.length > 1 ? 1 : s.echo; // more copies of two lines would be a wall
      const copies = Array.from({length: each * 2}, (_, c) => {
        const d = (c % 2 ? 1 : -1) * (Math.floor(c / 2) + 1);
        return `<div aria-hidden="true" style="position:absolute;inset:0;z-index:-1;${css(block)};color:transparent;-webkit-text-stroke:.018em ${s.color2};transform:translateY(${n(d * 100 * (q - gone))}%);opacity:${n((1 - (Math.abs(d) - 1) / each * 0.7) * clamp(q * 3) * (1 - gone))}">${body.replaceAll(/color:#\w+/g, 'color:transparent')}</div>`;
      }).join('');
      if (s.exit === 'echo') wrap.opacity = n(1 - clamp((o - 0.5) * 2));
      return `${shade}<div style="position:absolute;left:${s.x}%;top:${W > H ? s.yWide : s.y}%;width:${s.width}%;transform:translate(-50%,-50%) rotate(${s.rotate}deg);text-align:${s.align}"><div class="tb" style="position:relative;isolation:isolate;display:inline-block;max-width:100%;${css(wrap)}">${copies}<div style="${css(block)}">${body}</div></div></div>`;
    }
    return `${shade}<div style="position:absolute;left:${s.x}%;top:${W > H ? s.yWide : s.y}%;width:${s.width}%;transform:translate(-50%,-50%) rotate(${s.rotate}deg);text-align:${s.align}"><div class="tb" style="display:inline-block;max-width:100%;${css(wrap)}"><div style="${css(block)}">${body}</div></div></div>`;
  }
  const hex = (x) => Math.round(clamp(x) * 255).toString(16).padStart(2, '0');

  /** Words grouped into short lines. A phrase ends at a pause, a punctuation mark or the end of a subtitle, and is split evenly so no line is left with one lonely word. */
  function group(words, max) {
    const phrases = [];
    for (const w of words) {
      const last = phrases.at(-1)?.at(-1);
      if (!last || last.end || w.a - last.b > 0.6 || /[.,;:!?…]$/.test(last.t)) phrases.push([w]); else phrases.at(-1).push(w);
    }
    const lines = phrases.flatMap((p) => {
      const count = Math.ceil(p.length / max);
      return Array.from({length: count}, (_, i) => p.slice(Math.round((i * p.length) / count), Math.round(((i + 1) * p.length) / count)));
    });
    return lines.map((ws, i) => {
      const next = lines[i + 1]?.[0].a ?? Infinity, end = ws.at(-1).b;
      return {ws, a: ws[0].a, b: Math.min(next, end + 0.35)}; // stay until the next line when it comes soon
    });
  }

  function captionHTML(s, t, W, H) {
    s.lines ??= group(s.captions, s.enter === 'single' ? 1 : s.words);
    const l = s.lines.find((x) => t >= x.a && t < x.b);
    if (!l) return '';
    const size = (s.size * (s.fit ?? 1) * Math.min(W, H)) / 100, active = l.ws.findLastIndex((w) => t >= w.a);
    const html = l.ws.map((w, i) => {
      const on = i === active, st = {display: 'inline-block'};
      if (s.enter === 'word' && on) st.color = s.color2;
      if (s.enter === 'chip') Object.assign(st, {padding: '.04em .2em', margin: '0 -.12em', 'border-radius': '.22em'}, on ? {background: s.color2, color: s.boxText, 'text-shadow': 'none'} : {});
      if (s.enter === 'bounce' && on) Object.assign(st, {color: s.color2, transform: `scale(${n(1 + 0.12 * back((t - w.a) / 0.18))}) rotate(-2deg)`});
      if (s.enter === 'appear') { const q = out3((t - w.a) / 0.22); Object.assign(st, {opacity: n(q), transform: `translateY(${n((1 - q) * 0.25)}em)`}); }
      if (s.enter === 'fill') { const q = n(clamp((t - w.a) / Math.max(0.05, w.b - w.a)) * 100); Object.assign(st, {'background-image': `linear-gradient(90deg,${s.color2} ${q}%,${s.color}88 ${q}%)`, '-webkit-background-clip': 'text', color: 'transparent', 'text-shadow': 'none', filter: s.shadow ? `drop-shadow(0 .04em .12em rgba(0,0,0,${s.shadow}))` : undefined}); }
      return `<span style="${css(st)}">${esc(s.punctuation ? w.t : w.t.replace(/[.,;:…]+$/, ''))}</span>`;
    }).join(' ');
    const st = {
      display: 'inline-block', 'font-family': family(s.font), 'font-weight': s.weight, 'font-size': `${n(size)}px`, 'line-height': s.box ? 1.5 : 1.16, 'letter-spacing': `${s.tracking}em`, 'word-spacing': s.enter === 'bounce' ? '.2em' : '.05em', color: s.color, 'text-wrap': 'balance',
      '-webkit-text-stroke': s.outline ? `${s.outline}em #000` : undefined, 'paint-order': 'stroke fill', 'text-shadow': s.shadow ? `0 .05em .25em rgba(0,0,0,${s.shadow})` : undefined,
      transform: s.enter === 'single' ? `scale(${n(0.8 + 0.2 * back((t - l.a) / 0.16))})` : undefined, opacity: s.enter === 'none' ? n(out3((t - l.a + 0.03) / 0.12)) : undefined,
    };
    const box = s.box ? `background:${s.box};padding:.14em .5em .18em;border-radius:.22em;box-decoration-break:clone;-webkit-box-decoration-break:clone` : '';
    return `<div style="position:absolute;left:7%;right:7%;top:${W > H ? s.yWide : s.y}%;transform:translateY(-50%);text-align:center"><div class="tb tw" style="${css(st)}"><span style="${box}">${html}</span></div></div>`;
  }

  /** Fills in a plan entry with its style and defaults. Throws on names that do not exist. */
  function resolve(item) {
    if (!item || typeof item !== 'object') throw new Error('Each title is an object with a "text"');
    const cap = !!item.captions, set = cap ? CAPTIONS : TITLES, name = item.style ?? Object.keys(set)[0];
    if (!Object.hasOwn(set, name)) throw new Error(`Unknown ${cap ? 'caption' : 'title'} style "${name}". Use one of: ${Object.keys(set).join(', ')}`);
    const base = cap ? CAPTION : TITLE, s = {...base, ...set[name], ...(item.y === undefined ? {} : {yWide: item.y}), ...item, style: name};
    const extra = Object.keys(item).filter((k) => !Object.hasOwn(base, k) && !['text', 'style', 'at', 'dur', 'captions', 'behind', 'use', 'sample'].includes(k));
    if (extra.length) throw new Error(`Unknown setting "${extra[0]}". Settings: ${Object.keys(base).join(', ')}`);
    // Settings end up inside the page, so only known values pass.
    const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i, WORDS = {case: Object.keys(CASE), case2: Object.keys(CASE), align: ['left', 'center', 'right'], mark: ['none', 'marker', 'label', 'underline', 'stroke', 'circle'], enter: Object.values(set).map((x) => x.enter).concat(base.enter, cap ? [] : ['fade', 'words']), exit: ['none', 'fade', 'blur', 'mask', 'flex', 'echo']};
    for (const [k, v] of Object.entries(item)) {
      const want = typeof (k === 'tracking2' ? 0 : ['at', 'dur'].includes(k) ? 0 : base[k]);
      if (Object.hasOwn(WORDS, k) && !WORDS[k].includes(v)) throw new Error(`"${k}" is one of: ${[...new Set(WORDS[k].filter(Boolean))].join(', ')}`);
      if (/^(color2?|markColor|box|boxText)$/.test(k) && !(typeof v === 'string' && (HEX.test(v) || (k === 'box' && v === '')))) throw new Error(`"${k}" needs a colour like #ff5a36`);
      if (want === 'number' && !Number.isFinite(v)) throw new Error(`"${k}" needs a number`);
      if (want === 'boolean' && typeof v !== 'boolean') throw new Error(`"${k}" is true or false`);
    }
    for (const f of [s.font, s.font2].filter(Boolean)) if (!Object.hasOwn(FONTS, f)) throw new Error(`Unknown font "${f}". Fonts: ${Object.keys(FONTS).join(', ')}`);
    if (cap) { s.at = 0; s.dur = Math.max(0, ...s.captions.map((w) => w.b)) + 0.4; return s; }
    if (typeof s.text !== 'string' || !plain(s.text)) throw new Error('A title needs text');
    s.at ??= 0; s.dur ??= readTime(s.text);
    if (!(s.at >= 0 && s.dur > 0)) throw new Error('"at" and "dur" need positive numbers of seconds');
    return s;
  }

  const html = (s, t, W, H) => (t < 0 || t >= s.dur ? '' : s.captions ? captionHTML(s, t, W, H) : titleHTML(s, t, W, H));

  const loading = new Map();
  function loadFont(name, base) {
    if (!loading.has(name)) loading.set(name, new FontFace(`Titular ${name}`, `url("${base}${FONTS[name]}")`, {weight: '100 900', stretch: '50% 150%'}).load().then((f) => document.fonts.add(f)));
    return loading.get(name);
  }
  const loadFonts = (styles, base) => Promise.all(['Inter Tight', ...styles.flatMap((s) => [s.font, s.font2])].filter(Boolean).map((f) => loadFont(f, base)));

  /** Shrinks a title that would not fit. Returns how much it had to shrink (1 = nothing). */
  function fit(s, el, W, H) {
    // Keep the line breaks the writer chose, unless that makes the letters much smaller.
    s.nowrap = !s.captions && !s.box;
    if (s.nowrap && measure(s, el, W, H) < 0.72 && !s.fill) { s.nowrap = false; measure(s, el, W, H); }
    return s.captions || s.box ? measure(s, el, W, H) : s.fit;
  }
  function measure(s, el, W, H) {
    s.fit = 1; s.rows = null;
    if (s.fill) {
      el.innerHTML = html({...s, width: 1000, nowrap: true}, s.dur * 0.6, W, H);
      s.rows = [...el.querySelector('.tb').firstChild.children].map((row) => {
        const w = [...row.querySelectorAll('.tw')].map((x) => x.getBoundingClientRect()), scale = el.getBoundingClientRect().width / Math.max(1, el.offsetWidth) || 1;
        return (W * s.width * scale) / 102 / Math.max(1, Math.max(...w.map((r) => r.right)) - Math.min(...w.map((r) => r.left)));
      });
      const cap = 2.2 * Math.min(...s.rows); // a two-letter line would crush the others
      s.rows = s.rows.map((r) => Math.min(r, cap));
    }
    const times = s.captions ? (s.captions.length && html(s, s.captions[0].a, W, H), s.lines.map((l) => (l.a + l.b) / 2)) : [s.dur * 0.6];
    let k = 1;
    for (const t of times) {
      el.innerHTML = html(s, t, W, H);
      const box = el.querySelector('.tb'), room = box.parentElement.offsetWidth, rows = s.nowrap ? [...box.lastElementChild.children].map((r) => [...r.querySelectorAll('.tw')]) : [...el.querySelectorAll('.tw')].map((w) => [w]);
      const scale = el.getBoundingClientRect().width / Math.max(1, el.offsetWidth) || 1; // the sheet and the gallery draw it smaller
      for (const ws of rows.filter((r) => r.length)) {
        const rects = ws.map((w) => w.getBoundingClientRect()), wide = (Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left))) / scale;
        k = Math.min(k, room / Math.max(1, wide));
      }
      k = Math.min(k, (H * (s.fill && H > W * 1.6 ? SAFE.tall[1] - SAFE.tall[0] : 0.8)) / box.offsetHeight);
    }
    s.fit = k < 1 ? Math.floor(k * 98) / 100 : 1;
    return s.fit;
  }

  // Looking at the footage. A picture is a small grid of brightness values, enough to judge contrast and clutter.
  const GRID = 96;
  const linear = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  const rgb = (h) => [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16));
  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  async function look(url) {
    const img = await createImageBitmap(await (await fetch(url)).blob()), c = document.createElement('canvas');
    c.width = c.height = GRID;
    const x = c.getContext('2d', {willReadFrequently: true}); // reading many pictures back from the graphics card can freeze Chrome
    x.drawImage(img, 0, 0, GRID, GRID); img.close();
    const d = x.getImageData(0, 0, GRID, GRID).data;
    return Float32Array.from({length: GRID * GRID}, (_, i) => lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]));
  }

  /** How readable the words are over the pictures when they move down by dy. Each word is judged alone, on the hardest part of what is behind it. */
  function judge(pics, words, dy, shade, share = 0.15) {
    let worst = 21, clutter = 0;
    for (const p of pics) for (const w of words) {
      const l = clamp(Math.floor(w.l * GRID), 0, GRID - 1), r = clamp(Math.ceil(w.r * GRID), l + 1, GRID), t = clamp(Math.floor((w.t + dy) * GRID), 0, GRID - 1), b = clamp(Math.ceil((w.b + dy) * GRID), t + 1, GRID), cs = [];
      const at = (x, y) => p[y * GRID + x] * (1 - shade);
      let edges = 0;
      for (let y = t; y < b; y++) for (let x = l; x < r; x++) {
        const v = at(x, y);
        cs.push(contrast(w.lum, v));
        if (x > l) edges += Math.abs(Math.sqrt(v) - Math.sqrt(at(x - 1, y)));
        if (y > t) edges += Math.abs(Math.sqrt(v) - Math.sqrt(at(x, y - 1)));
      }
      worst = Math.min(worst, cs.sort((a, z) => a - z)[Math.floor(cs.length * share)]);
      clutter = Math.max(clutter, edges / cs.length);
    }
    return {worst, clutter};
  }

  /** The same colour, dark enough for a bright picture. Pale and yellow colours turn black, because they look like mud when dark. */
  function darker(h) {
    let c = rgb(h);
    const min = Math.min(...c), max = Math.max(...c);
    if (max - min < 90 || lum(...c) > 0.6) return '#141414';
    c = c.map((v) => ((v - min * 0.8) * max) / (max - min * 0.8));
    while (lum(...c) > 0.13) c = c.map((v) => v * 0.94);
    return `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  }

  /** The part of the frame a title fills, from 0 to 1. */
  function area(s, el, W, H) {
    el.innerHTML = html(s, s.dur * 0.6, W, H);
    const f = el.getBoundingClientRect(), k = f.width / Math.max(1, el.offsetWidth) || 1, block = el.querySelector('.tb').getBoundingClientRect(), ws = [...el.querySelectorAll('.tw')].map((w) => w.getBoundingClientRect());
    // The lines give the height, because a word's own box is taller than its letters.
    const words = [...el.querySelectorAll('.tb > div:last-child .w')].map((e) => {
      const r = e.getBoundingClientRect(), mid = (r.top + r.bottom) / 2, high = parseFloat(getComputedStyle(e).fontSize) * k * 0.4;
      return {l: (r.left - f.left) / k / W, r: (r.right - f.left) / k / W, t: (mid - high - f.top) / k / H, b: (mid + high - f.top) / k / H, strong: !!e.closest('.strong')};
    });
    return {words, l: (Math.min(...ws.map((w) => w.left)) - f.left) / k / W, r: (Math.max(...ws.map((w) => w.right)) - f.left) / k / W, t: (block.top - f.top) / k / H, b: (block.bottom - f.top) / k / H};
  }

  const SAFE = {tall: [0.14, 0.65], wide: [0.06, 0.94]}; // tall: clear of the Reels and TikTok buttons

  /** Finds a calm, readable place for a title and the ink that suits it. Only decides what the plan left open. */
  function place(s, item, el, pics, faces, W, H) {
    if (s.captions || !pics.length) return null;
    const box = area(s, el, W, H), key = W > H ? 'yWide' : 'y', home = s[key], half = (box.b - box.t) / 2, [lo, hi] = H > W * 1.6 ? SAFE.tall : SAFE.wide;
    const filled = s.mark === 'marker' || s.mark === 'label', boxed = !!s.box, dark = [darker(s.color), darker(s.color2)];
    // Words on a box, a marker or a label have their own background, so only the others are judged.
    const ink = (cs, cost) => ({cs, cost, dark: cs === dark, words: box.words.filter((w) => !boxed && !(filled && w.strong)).map((w) => ({...w, lum: lum(...rgb(cs[w.strong ? 1 : 0]))}))});
    const inks = [ink([s.color, s.color2], 0), ...(boxed || item.color || item.color2 ? [] : [ink(dark, 0.2), ink([s.color, s.color], 0.4)])]; // last: give up the accent colour
    const share = item.behind ? 0.5 : 0.15; // behind a person, the part they cover does not count
    const bright = pics.reduce((a, p) => a + p.reduce((x, y) => x + y, 0) / p.length, 0) / pics.length; // a shade on a daylight picture looks like dirt
    const spots = [home];
    if (item.y === undefined && !item.behind) for (let y = lo + half; y <= hi - half; y += 0.02) spots.push(y * 100);
    let best;
    const shades = boxed || item.shade !== undefined || item.behind ? [s.shade] : [0, 0.45, 0.65];
    for (const y of spots) for (const ink of inks) for (const shade of ink.dark ? [s.shade] : shades) {
      const at = {...box, t: y / 100 - half, b: y / 100 + half}, j = judge(pics, ink.words, (y - home) / 100, shade, share);
      const face = Math.max(0, ...faces.map((f) => (Math.max(0, Math.min(at.r, f.r) - Math.max(at.l, f.l)) * Math.max(0, Math.min(at.b, f.b) - Math.max(at.t, f.t))) / ((f.r - f.l) * (f.b - f.t))));
      const score = 2.4 * clamp((j.worst - 1.3) / 3.2) - (j.worst < 2.5 ? 1 : 0) - 5 * Math.min(0.25, j.clutter) - Math.abs(y - home) / 90 - (item.behind ? 0 : 3 * face) - ink.cost - shade * (0.7 + 5 * bright);
      if (!best || score > best.score + 1e-6) best = {score, y, ink, shade, ...j};
    }
    const did = [];
    if (Math.abs(best.y - home) > 1) { s[key] = Math.round(best.y * 10) / 10; did.push(`moved to y ${Math.round(best.y)}`); }
    if (best.ink.cost === 0.4 && !filled && s.color2 !== s.color) { s.color2 = s.color; did.push('plain accent'); }
    if (best.ink.dark) { s.color = dark[0]; if (!filled) { s.color2 = dark[1]; s.markColor = darker(s.markColor); } s.glow = 0; did.push('dark ink'); }
    s.shade = best.shade;
    if (best.shade && item.shade === undefined) {
      for (s.shade = 0.2; s.shade < 0.65 && judge(pics, best.ink.words, (best.y - home) / 100, s.shade).worst < 3;) s.shade = n(s.shade + 0.05); // no darker than it needs to be
      did.push('soft shade behind it');
    }
    s.contrast = judge(pics, best.ink.words, (best.y - home) / 100, s.shade, share).worst;
    return did.join(', ');
  }

  globalThis.Titular = {SAFE, moments, look, place, area, FONTS, TITLES, CAPTIONS, resolve, html, fit, loadFonts, readTime, plain};
})();
