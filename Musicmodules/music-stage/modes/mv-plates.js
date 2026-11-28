/*
 * 映画（mv）舞台的分镜库（一）：片头、霓虹线稿、逐字大字、纸张手写；以及海报舞台也用的小工具（util）。
 * 3D 的几个在 mv-plates-3d.js。
 *
 * 每个分镜是 factory(ctx) → { render(f, out) → 后期参数 }：
 *   ctx.eng   渲染核心（MusicStageMvEngine.createEngine 的返回）
 *   ctx.art   Nova 的图（maid 全身、chibi Q 版），加载完之前是 null，分镜要能不带图画
 *   f         这一帧：t 歌曲时间、lt 镜头内时间、p 镜头进度、entry 镜头、shot 镜头里的句子、
 *             line 当前句、prev 上一句、audio {power, bass, impact}、track、W/H 逻辑尺寸
 * render 必须盖满 out（HDR 线性色），只由 f 决定。
 */
(function (global) {
    'use strict';

    const E = global.MusicStageMvEngine;
    const { clamp, lerp, ease, prog, rgba, font, hud, wordsOf, fit, wrap, isLatin, rng, hash, linear } = E;
    const registry = new Map();
    const register = (id, factory) => registry.set(id, factory);

    /* ───────────── 歌词小工具 ───────────── */

    // 一句在 t 时每个词唱了多少（0..1）
    const sung = (w, t) => clamp((t - w.start) / Math.max(0.05, w.end - w.start));
    const display = (s, upper) => (upper && isLatin(s) ? s.toUpperCase() : s);

    // 逐词画一句：已唱的亮、没唱的暗，词进来时上浮。返回总宽
    const drawLine = (c, line, t, x, y, { size, family = 'sans', weight = 800, on = rgba('bone', 1), off = rgba('bone', 0.22), upper = false, align = 'left', lift = 10, key = null, keyColour = rgba('pink', 1), style = '' } = {}) => {
        const words = wordsOf(line);
        c.font = font(family, size, weight, style);
        const texts = words.map(w => display(w.text, upper));
        const widths = texts.map(s => c.measureText(s).width);
        const total = widths.reduce((a, b) => a + b, 0);
        let px = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
        c.textAlign = 'left';
        words.forEach((w, i) => {
            const k = sung(w, t);
            const appear = prog(t, w.start - 0.12, w.start + 0.12);
            const dy = (1 - appear) * lift;
            c.fillStyle = off;
            c.fillText(texts[i], px, y);
            if (k > 0) {
                const isKey = key !== null && i === key;
                c.save();
                c.fillStyle = isKey ? keyColour : on;
                c.beginPath();
                // 唱到哪亮到哪：词内按进度从左往右揭开
                c.rect(px - 2, y - size * 1.2 - lift, widths[i] * ease.outCubic(k) + 4, size * 1.7 + lift * 2);
                c.clip();
                c.fillText(texts[i], px, y - dy * 0.0);
                c.restore();
            }
            px += widths[i];
        });
        return total;
    };

    // 一句里「最重的词」：最长的实词，一样长取靠后的
    const keyWord = (line) => {
        const words = wordsOf(line);
        let best = -1, len = 0;
        words.forEach((w, i) => {
            const n = w.core.length;
            const minor = /^(the|a|an|of|to|in|on|at|and|or|my|me|you|i|is|it|的|了|在|是|我|你|他|她|吗|呢|吧|啊)$/i.test(w.core);
            if (!minor && n >= len && /[\p{L}\p{N}]/u.test(w.core)) { best = i; len = n; }
        });
        return best;
    };

    const lineIn = (f, line) => (line ? prog(f.t, line.startTime - 0.35, line.startTime + 0.25) : 0);
    const translationOf = (line) => {
        const tr = String(line?.translation || '').trim();
        return /[\p{L}\p{N}]/u.test(tr) && tr !== line.fullText ? tr : '';
    };

    /* ───────────── Nova 的图 ───────────── */

    // 霓虹线稿：上半身（头到胸）或全身，青 → 粉渐变
    const neon = (eng, rec, key, opts, stops) => eng.derive(rec, `neon:${key}`, (img) => {
        const art = E.lineArt(img, opts);
        return { ...art, tinted: E.tintCanvas(art.canvas, stops, Math.PI * 0.35) };
    });
    const solid = (eng, rec, key, colour, opts) => eng.derive(rec, `solid:${key}`, img => E.silhouette(img, colour, opts));
    const BUST = { crop: [0.2, 0.0, 0.8, 0.3], height: 1000 };
    const FULL = { crop: [0, 0, 1, 1], height: 1400 };
    const NEON_STOPS = [[0, '#7ef0ff'], [0.55, '#41e2ff'], [1, '#ff5a9b']];

    /* ───────────── 背景着色器 ───────────── */

    const nightBg = (eng) => new eng.Pass(`
uniform vec3 uA; uniform vec3 uB; uniform vec3 uGlow; uniform vec2 uGlowAt; uniform float uGlowR; uniform float uT; uniform float uGrid; uniform float uPulse;
void main() {
    vec2 px = fragPx();
    vec2 uv = vUv;
    vec3 col = mix(uB, uA, smoothstep(0.0, 1.0, uv.y));
    float d = length((px - uGlowAt) / uGlowR);
    col += uGlow * exp(-d * d * 1.6) * (0.55 + 0.45 * uPulse);
    // 点阵
    vec2 g = mod(px, 24.0) - 12.0;
    col += vec3(0.5, 0.7, 1.0) * 0.010 * uGrid * (1.0 - smoothstep(0.6, 1.4, length(g)));
    // 漂浮的光尘
    for (int i = 0; i < 2; i++) {
        float s = 70.0 + float(i) * 55.0;
        vec2 q = px / s + vec2(0.0, -uT * (0.05 + 0.03 * float(i)));
        vec2 cell = floor(q);
        vec2 f = fract(q) - 0.5;
        float h = hash12(cell + float(i) * 13.0);
        vec2 o = vec2(hash12(cell + 7.1), hash12(cell + 3.3)) - 0.5;
        float r = length(f - o * 0.7);
        float tw = 0.5 + 0.5 * sin(uT * (1.0 + h * 2.0) + h * 30.0);
        col += mix(vec3(0.25, 0.8, 1.0), vec3(1.0, 0.35, 0.6), h) * step(0.82, h) * smoothstep(0.06, 0.0, r) * 0.35 * tw;
    }
    gl_FragColor = vec4(col, 1.0);
}`, {
        uA: { value: new eng.T.Vector3() }, uB: { value: new eng.T.Vector3() }, uGlow: { value: new eng.T.Vector3() }, uGlowAt: { value: new eng.T.Vector2() },
        uGlowR: { value: 600 }, uT: { value: 0 }, uGrid: { value: 1 }, uPulse: { value: 0 }
    });

    /* ───────────── 平涂人物、排版小件 ───────────── */

    // 平涂的 Nova（engine.celArt），图没好时 null
    const cel = (eng, rec, key, opts) => (rec?.ready ? eng.derive(rec, `cel:${key}`, img => E.celArt(img, opts)) : null);
    // 专门画的插画（assets/deskpet/nova/mv/*.png）到了就用它，没有就退回立绘裁切
    // 插画四周常留大片透明边：按 alpha 外框裁掉（缩小到 256 采样，算一次缓存在 rec 上）
    const alphaBox = (rec) => {
        if (rec.box) return rec.box;
        const img = rec.img, n = 256;
        const sw = Math.max(1, Math.round(n * img.width / Math.max(img.width, img.height)));
        const sh = Math.max(1, Math.round(n * img.height / Math.max(img.width, img.height)));
        const c = document.createElement('canvas'); c.width = sw; c.height = sh;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, sw, sh);
        const d = g.getImageData(0, 0, sw, sh).data;
        let x0 = sw, y0 = sh, x1 = -1, y1 = -1;
        for (let y = 0; y < sh; y += 1) for (let x = 0; x < sw; x += 1) {
            if (d[(y * sw + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        rec.box = x1 < 0 ? [0, 0, 1, 1] : [Math.max(0, (x0 - 1) / sw), Math.max(0, (y0 - 1) / sh), Math.min(1, (x1 + 2) / sw), Math.min(1, (y1 + 2) / sh)];
        return rec.box;
    };
    const figure = (ctx, eng, key, fbKey, fbOpts) => {
        const il = ctx.art?.[key];
        if (il?.ready) {
            const opts = { crop: alphaBox(il), height: 1200, colours: 24 };
            return { rec: il, key: `il:${key}`, opts, art: cel(eng, il, `il:${key}`, opts) };
        }
        const rec = ctx.art?.maid;
        return { rec, key: fbKey, opts: fbOpts, art: cel(eng, rec, fbKey, fbOpts) };
    };
    // 画平涂人物：外发光（模糊同形）先垫在人物后面，人物本身不加亮，颜色保持平涂原样
    const drawCel = (a, b, art, x, y, w, h, { glow = 0.5, alpha = 1, tint = '#ffd2e4' } = {}) => {
        if (!art) return;
        const s = w / art.w, p = art.pad * s;
        if (glow > 0) {
            if (!art.tinted || art.tintKey !== tint) {
                const c = document.createElement('canvas');
                c.width = art.halo.width; c.height = art.halo.height;
                const g = c.getContext('2d');
                g.drawImage(art.halo, 0, 0);
                g.globalCompositeOperation = 'source-in';
                g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height);
                art.tinted = c; art.tintKey = tint;
            }
            a.save(); a.globalAlpha = glow * alpha; a.drawImage(art.tinted, x - p, y - p, w + p * 2, h + p * 2); a.restore();
        }
        a.save(); a.globalAlpha = alpha; a.drawImage(art.canvas, x, y, w, h); a.restore();
        void b;
    };

    // 一排字按唱的进度逐字从空心变实心（没唱到的只有描边）
    const typeWords = (a, words, t, x, y, { size, family = 'display', weight = 900, fill = rgba('bone', 1), outline = rgba('bone', 0.35), align = 'left', upper = true, pop = true } = {}) => {
        a.save();
        a.font = font(family, size, weight);
        a.textAlign = 'left';
        a.lineJoin = 'round';
        const items = [];
        words.forEach((w) => {
            const gs = E.graphemes(display(w.text, upper));
            const n = Math.max(1, gs.filter(g => g.trim()).length);
            let k = 0;
            gs.forEach((g) => {
                const on = g.trim() ? w.start + (w.end - w.start) * (k / n) : w.start;
                if (g.trim()) k += 1;
                items.push({ g, on, wd: a.measureText(g).width });
            });
        });
        const total = items.reduce((m, it) => m + it.wd, 0);
        let px = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
        items.forEach((it) => {
            if (it.g.trim()) {
                const k = prog(t, it.on - 0.03, it.on + 0.09, ease.outCubic);
                if (k > 0) {
                    a.save();
                    const sc = pop ? 1 + (1 - k) * 0.25 : 1;
                    a.translate(px + it.wd / 2, y);
                    a.scale(sc, sc);
                    a.fillStyle = fill;
                    a.globalAlpha = Math.min(1, 0.3 + k);
                    a.fillText(it.g, -it.wd / 2, 0);
                    a.restore();
                } else {
                    a.lineWidth = Math.max(1, size * 0.018);
                    a.strokeStyle = outline;
                    a.strokeText(it.g, px, y);
                }
            }
            px += it.wd;
        });
        a.restore();
        return total;
    };
    // 一句拆两排（按宽度对半），返回 [前半词, 后半词]
    const splitRows = (a, line, size, family = 'display', upper = true) => {
        const words = wordsOf(line);
        a.font = font(family, size, 900);
        const ws = words.map(w => a.measureText(display(w.text, upper)).width);
        const total = ws.reduce((m, v) => m + v, 0);
        let acc = 0, cut = words.length;
        for (let i = 0; i < words.length; i += 1) { if (acc + ws[i] / 2 > total / 2 && i > 0) { cut = i; break; } acc += ws[i]; }
        return [words.slice(0, cut), words.slice(cut)];
    };
    const rowsFit = (a, rows, maxW, maxSize, family = 'display', upper = true) => {
        let size = maxSize;
        rows.forEach((r) => {
            const s = r.map(w => display(w.text, upper)).join('');
            if (s) size = Math.min(size, fit(a, s, family, 900, maxW, maxSize, 28));
        });
        return size;
    };

    // 原版那种版式：左下「PLATE nn // 标签」+ 一行中文字幕，左上几行小字，四角细角标
    const plateFrame = (a, f, W, H, { no, tag, accent = 'pink', caption = null, dark = true } = {}) => {
        const ink = dark ? 'bone' : '#2a2630';
        const line = f.line;
        const cap = caption ?? (line ? (translationOf(line) || '') : '');
        hud.cropMarks(a, W, H, { inset: 28, len: 14, colour: rgba(ink, 0.35) });
        hud.label(a, `PLATE ${String(no ?? f.entry.index + 1).padStart(2, '0')}  //  ${tag}`, W * 0.035, H - 70, { size: 11, colour: rgba(accent, 0.9), weight: 600 });
        if (cap) {
            a.save(); a.font = font('sans', 17, 600); a.fillStyle = rgba(ink, 0.82);
            a.fillText(fitStr(a, cap, W * 0.5), W * 0.035, H - 44); a.restore();
        }
        const top = [`${String(f.track.title || 'UNTITLED').toUpperCase().slice(0, 40)}  //  ${String(f.track.artist || 'NOVA').toUpperCase().slice(0, 24)}`,
            `SEQ ${String(f.entry.index).padStart(3, '0')}  ·  ${String(f.entry.kind).toUpperCase()}  ·  ${hud.timecode(f.t)}`];
        top.forEach((s, i) => hud.label(a, s, W * 0.035, 52 + i * 16, { size: 10, colour: rgba(ink, 0.38) }));
        hud.label(a, `${(f.t / Math.max(1, f.duration) * 100).toFixed(1)}%  //  VCP-MV`, W * 0.965, H - 44, { size: 10, align: 'right', colour: rgba(ink, 0.35) });
    };

    // 竖直上升的星光细线（原版人物镜里那种）
    const starRain = (b, W, H, t, seed, { n = 40, colour = 'cyan', x0 = 0, x1 = 1 } = {}) => {
        const R = rng(seed);
        for (let i = 0; i < n; i += 1) {
            const x = W * (x0 + (x1 - x0) * R()), sp = 40 + R() * 90, len = 30 + R() * 90, ph = R();
            const y = H * 1.1 - ((t * sp + ph * H * 1.3) % (H * 1.3));
            const g = b.createLinearGradient(x, y, x, y + len);
            g.addColorStop(0, rgba(colour, 0.9)); g.addColorStop(1, rgba(colour, 0));
            b.fillStyle = g; b.fillRect(x - 0.6, y, 1.2, len);
            if (R() > 0.6) { b.fillStyle = rgba('bone', 0.9); b.fillRect(x - 1.2, y - 1.2, 2.4, 2.4); }
        }
    };

    /* ───────────── 片头 title（线稿画出来 → 平涂上色，右边标题块） ───────────── */

    register('title', (ctx) => {
        const { eng } = ctx;
        const bg = nightBg(eng);
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                bg.set({ uA: linear('#06060b'), uB: linear('#0a0a14'), uGlow: linear('#2a0f22').map(v => v * 0.8), uGlowAt: [W * 0.3, H * 0.45], uGlowR: 620, uT: t, uGrid: 0.35, uPulse: f.audio.power }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                const fig = figure(ctx, eng, 'bustSide', 'bust', BUST);
                const line = fig.rec && neon(eng, fig.rec, fig.key, fig.opts, [[0, '#7ef0ff'], [1, '#41e2ff']]);
                const art = fig.art;
                const dur = Math.max(4, f.entry.end - f.entry.start);
                const draw = prog(lt, 0.4, Math.min(3.4, dur * 0.45), ease.inOutCubic);
                const fill = prog(lt, Math.min(3.0, dur * 0.4), Math.min(4.6, dur * 0.6), ease.inOutSine);
                const h = H * 0.86, w = art ? h * art.w / art.h : h * 0.6;
                const x = W * 0.06, y = H * 0.1;
                // 一颗流星划进来
                const mk = prog(lt, 0, 1.6, ease.outCubic);
                if (mk < 1) {
                    const mx = lerp(W * 0.05, x + w * 0.7, mk), my = lerp(H * 0.2, H * 0.06, mk);
                    b.strokeStyle = rgba('cyan', 0.8 * (1 - mk)); b.lineWidth = 2;
                    b.beginPath(); b.moveTo(mx - 120, my + 40); b.quadraticCurveTo(mx - 50, my + 4, mx, my); b.stroke();
                    b.fillStyle = rgba('pink', 1); b.beginPath(); b.arc(mx, my, 4, 0, Math.PI * 2); b.fill();
                }
                if (line && fill < 1) {
                    b.save(); b.globalAlpha = 1 - fill;
                    b.beginPath(); b.rect(x - 10, y - 10, w + 20, (h + 20) * draw); b.clip();
                    b.drawImage(line.tinted, x, y, w, h);
                    b.restore();
                }
                if (art && fill > 0) drawCel(a, b, art, x, y, w, h, { glow: 0.8, alpha: fill });
                // 标题块
                const tx = W * 0.56, maxW = W * 0.38;
                const k1 = prog(lt, 1.0, 2.0);
                hud.label(a, `PLATE 01  //  ${String(f.track.album || 'SINGLE').toUpperCase().slice(0, 30)}  //  VCP MUSIC VIDEO`, tx, H * 0.3, { size: 10, colour: rgba('bone', 0.45 * k1) });
                const title = f.track.title || '未命名';
                a.save();
                a.globalAlpha = k1;
                const size = fit(a, title, 'serif', 700, maxW, 72, 30);
                a.font = font('serif', size, 700);
                a.fillStyle = rgba('bone', 1);
                a.fillText(title, tx, H * 0.3 + 18 + size);
                a.restore();
                const k2 = prog(lt, 1.6, 2.6);
                const ay = H * 0.3 + 18 + size + 40;
                if (f.track.artist) {
                    a.save(); a.globalAlpha = k2; a.font = font('serif', 26, 400, 'italic'); a.fillStyle = rgba('pink', 1);
                    a.fillText(fitStr(a, f.track.artist, maxW), tx + 2, ay); a.restore();
                }
                hud.rule(a, tx, ay + 22, tx + maxW * ease.outCubic(k2), rgba('bone', 0.25));
                const meta = [['VOCALS', f.track.artist || '—'], ['SYSTEM', `LENGTH ${hud.timecode(f.duration).slice(0, 5)}  ·  ${f.lines.length} LINES`], ['ROUTE', 'VCP  →  STAGE  →  MV']];
                meta.forEach(([kk, v], i) => {
                    const yy = ay + 52 + i * 18;
                    const k3 = prog(lt, 2.0 + i * 0.1, 2.5 + i * 0.1);
                    hud.label(a, kk, tx, yy, { size: 10, colour: rgba('dim', 0.9 * k3) });
                    hud.label(a, String(v).slice(0, 48), tx + 70, yy, { size: 10, colour: rgba('bone', 0.7 * k3) });
                });
                // 小波形
                const wy = ay + 128, k4 = prog(lt, 2.4, 3.2);
                hud.label(a, '♪ vcp_signal  //  live', tx, wy - 8, { size: 10, colour: rgba('cyan', 0.7 * k4) });
                a.strokeStyle = rgba('bone', 0.5 * k4); a.lineWidth = 1.2; a.beginPath();
                for (let i = 0; i <= 120; i += 1) {
                    const u = i / 120;
                    const v = Math.sin(u * 30 + t * 3) * Math.sin(u * 7 - t) * (8 + f.audio.power * 18) * Math.sin(Math.PI * u);
                    (i ? a.lineTo : a.moveTo).call(a, tx + 150 + u * (maxW - 150), wy + v);
                }
                a.stroke();
                // 数据表
                const rows = ['LAYER  CHN  HUE  STATUS', 'NV-01  0x41E2FF  CYAN  ACTIVE', 'NV-02  0xFF5A9B  PINK  ACTIVE', 'NV-03  0xEFE8DC  BONE  STANDBY'];
                rows.forEach((r, i) => hud.label(a, r, tx, wy + 40 + i * 15, { size: 10, colour: i && i < 3 ? rgba('pink', 0.75 * k4) : rgba('bone', 0.4 * k4) }));
                plateFrame(a, f, W, H, { no: 1, tag: 'OPENING TITLE', caption: f.track.title || '' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.6 });
                const end = f.entry.end - f.t;
                return { bloom: 0.7, threshold: 1.05, halation: 0.15, fade: 1 - prog(lt, 0, 1.0) + (end < 0.4 ? (0.4 - end) * 0.5 : 0), vignette: 0.55 };
            }
        };
    });

    /* ───────────── 平涂人物 + 大字 portrait ─────────────
     * 变体 0/2：人物在右，左边两排大字逐字由空心变实心（第二排换色），星光细线往上飘。
     * 变体 1：人物放进圆框，右边三排大字（骨白 / 青 / 粉）。 */

    register('portrait', (ctx) => {
        const { eng } = ctx;
        const bg = nightBg(eng);
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const ring = f.entry.variant === 1;
                const impact = f.audio.impact;
                bg.set({ uA: linear('#05060b'), uB: linear('#0a0c18'), uGlow: linear(ring ? '#16304a' : '#2a0f2a'), uGlowAt: [ring ? W * 0.3 : W * 0.74, H * 0.45], uGlowR: 600, uT: t, uGrid: 0.5, uPulse: Math.min(1, f.audio.power + impact) }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                const art = figure(ctx, eng, ring ? 'bustFront' : 'bustSide', 'bust', BUST).art;
                const enter = prog(lt, 0, 0.7, ease.outCubic);
                const line = f.line;
                const upper = line && isLatin(line.fullText);
                if (!ring) {
                    starRain(b, W, H, t, f.entry.index * 13 + 1, { n: 46, x0: 0.05, x1: 0.95 });
                    const h = H * 0.94, w = art ? h * art.w / art.h : h * 0.6;
                    const x = W - w - W * 0.02 + (1 - enter) * 60 + Math.sin(t * 0.3) * 4, y = H * 0.08 + f.p * 10;
                    // 一道弧形流光掠过人物头顶
                    const sk = prog(lt, 0.1, 1.4, ease.inOutSine);
                    b.strokeStyle = rgba('cyan', 0.7 * (1 - Math.abs(sk - 0.5) * 1.6)); b.lineWidth = 2;
                    b.beginPath(); b.moveTo(W * 0.42, H * 0.32); b.quadraticCurveTo(W * 0.62, H * 0.02, W * (0.6 + 0.35 * sk), H * 0.1); b.stroke();
                    drawCel(a, b, art, x, y, w, h, { glow: 0.8 });
                    if (line) {
                        const rows = splitRows(a, line, 120, 'display', upper);
                        const size = rowsFit(a, rows, W * 0.5, upper ? 120 : 110, 'display', upper);
                        const tx = W * 0.07, ty = H * 0.48;
                        hud.label(a, f.entry.kind === 'chorus' ? 'NOW FLYING' : 'NOW PLAYING', tx + 4, ty - size * 1.05, { size: 11, colour: rgba('bone', 0.6), weight: 600 });
                        typeWords(a, rows[0], t, tx, ty, { size, upper, fill: rgba('bone', 1), outline: rgba('bone', 0.3) });
                        if (rows[1].length) typeWords(a, rows[1], t, tx, ty + size * 0.98, { size, upper, fill: rgba('cyan', 1), outline: rgba('cyan', 0.3) });
                        hud.label(a, `L.${String(line.index + 1).padStart(3, '0')}  //  ${hud.timecode(line.startTime)}  //  SIGNAL ${(80 + f.audio.power * 20).toFixed(1)}`, tx + 4, ty + size * (rows[1].length ? 1.98 : 1) + 18, { size: 10, colour: rgba('bone', 0.4) });
                    }
                } else {
                    // 圆框人物
                    const cx = W * 0.3, cy = H * 0.5, R = H * 0.34;
                    const rk = prog(lt, 0, 0.9, ease.inOutCubic);
                    b.strokeStyle = rgba('cyan', 0.75); b.lineWidth = 2;
                    b.beginPath(); b.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * rk); b.stroke();
                    b.strokeStyle = rgba('pink', 0.6); b.lineWidth = 1;
                    b.beginPath(); b.arc(cx, cy, R * 1.08, t * 0.2, t * 0.2 + Math.PI * 1.2 * rk); b.stroke();
                    for (let i = 0; i < 60; i += 1) {
                        const an = i / 60 * Math.PI * 2 - t * 0.05;
                        const l = i % 5 ? 5 : 12;
                        a.strokeStyle = rgba('bone', 0.3); a.lineWidth = 1;
                        a.beginPath(); a.moveTo(cx + Math.cos(an) * (R * 1.14), cy + Math.sin(an) * (R * 1.14)); a.lineTo(cx + Math.cos(an) * (R * 1.14 + l), cy + Math.sin(an) * (R * 1.14 + l)); a.stroke();
                    }
                    if (art) {
                        const h = R * 2.5, w = h * art.w / art.h;
                        a.save(); a.beginPath(); a.arc(cx, cy, R - 4, 0, Math.PI * 2); a.clip();
                        a.fillStyle = 'rgba(10,12,22,0.9)'; a.fillRect(cx - R, cy - R, R * 2, R * 2);
                        a.drawImage(art.canvas, cx - w / 2 + (1 - enter) * 30, cy - R * 0.92, w, h);
                        a.restore();
                    }
                    [[cx - R, cy - R - 30], [cx + R, cy + R + 30]].forEach(([px, py]) => hud.cross(a, px, py, 8, rgba('bone', 0.5)));
                    if (line) {
                        const tx = W * 0.58;
                        const words = wordsOf(line);
                        const third = Math.ceil(words.length / 3);
                        const rows = [words.slice(0, third), words.slice(third, third * 2), words.slice(third * 2)].filter(r => r.length);
                        const size = rowsFit(a, rows, W * 0.37, upper ? 64 : 68, 'display', upper);
                        const cols = [['bone', 1], ['cyan', 1], ['pink', 1]];
                        hud.label(a, 'OPTICAL LOCK ENGAGED  //  HOLD THIS LINE', tx, H * 0.5 - size * rows.length * 0.55 - 14, { size: 10, colour: rgba('bone', 0.5) });
                        rows.forEach((r, i) => typeWords(a, r, t, tx, H * 0.5 - size * rows.length * 0.55 + size * (i + 0.95), { size, upper, fill: rgba(cols[i][0], 1), outline: rgba(cols[i][0], 0.28) }));
                        hud.label(a, `DEPARTURE ANGLE  ${(line.index * 7.3 % 90).toFixed(1)}°   //   GAZE ${(100 - f.p * 100).toFixed(0)}%`, tx, H * 0.5 + size * rows.length * 0.5 + 24, { size: 10, colour: rgba('pink', 0.7) });
                    }
                }
                plateFrame(a, f, W, H, { tag: ring ? 'OPTICAL LOCK' : 'NOW FLYING', accent: ring ? 'cyan' : 'pink' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.4 + impact });
                return { bloom: 0.6, threshold: 1.05, halation: 0.12, ca: 0.2 + impact * 0.8, vignette: 0.55 };
            }
        };
    });

    const fitStr = (c, s, maxW) => {
        if (c.measureText(s).width <= maxW) return s;
        const gs = E.graphemes(s);
        let lo = 0, hi = gs.length;
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c.measureText(`${gs.slice(0, m).join('')}…`).width <= maxW) lo = m; else hi = m - 1; }
        return `${gs.slice(0, lo).join('')}…`;
    };

    /* ───────────── 逐词大字 kinetic ───────────── */

    /* ───────────── 逐字大字（借镜：逐字错开入场、空心预告、挤压回弹） ───────────── */

    const F24 = 1 / 24;
    // 助词、语气词、假名：小一号，让实字更突出
    const PARTICLE = /^[的了吗呢啊吧着过地得之呀哦嘛啦哟\p{Script=Hiragana}ー、，。！？!?,.\s]$/u;
    const glyphs = (a, glow, text, w, t, { x, y, big, align, colour, glowColour = 'pink', family = 'sans', weight = 900, outline = null }) => {
        const gs = E.graphemes(text);
        const sizes = gs.map(g => big * (PARTICLE.test(g) ? 0.72 : 1));
        const widths = gs.map((g, i) => { a.font = font(family, sizes[i], weight); return a.measureText(g).width; });
        const total = widths.reduce((m, v) => m + v, 0);
        let px = align === 'center' ? x - total / 2 : x;
        // 每个字错开 2.5 帧，整词错开不超过词长的一半
        const step = Math.min(2.5 * F24, Math.max(0.02, (w.end - w.start) * 0.5 / Math.max(1, gs.length)));
        gs.forEach((g, i) => {
            const t0 = w.start - 0.06 + i * step;
            const pre = prog(t, t0 - 3 * F24, t0, ease.linear);
            const k = clamp((t - t0) / 0.28);
            const cx = px + widths[i] / 2;
            px += widths[i];
            if (pre <= 0) return;
            a.save();
            a.translate(cx, y);
            a.font = font(family, sizes[i], weight);
            a.textAlign = 'center';
            if (k <= 0) {
                // 空心预告：先出描边
                a.globalAlpha = pre * 0.55;
                a.strokeStyle = rgba(colour, 1);
                a.lineWidth = 2;
                a.strokeText(g, 0, 0);
                a.restore();
                return;
            }
            // 挤压回弹：先拉长落下，砸扁，再回正
            const sy = 1 + 0.28 * Math.exp(-k * 7) * Math.cos(k * 15);
            const sx = 1 / Math.sqrt(sy);
            const drop = (1 - ease.outExpo(clamp(k * 3))) * -sizes[i] * 0.25;
            a.translate(0, drop);
            a.scale(sx, sy);
            a.fillStyle = rgba(colour, 1);
            a.fillText(g, 0, 0);
            if (outline) { a.lineWidth = 2; a.strokeStyle = rgba(outline, 1); a.strokeText(g, 0, 0); }
            a.restore();
            if (glow) {
                glow.save(); glow.translate(cx, y + drop); glow.scale(sx, sy);
                glow.font = font(family, sizes[i], weight); glow.textAlign = 'center';
                glow.globalAlpha = 0.35 + 0.4 * (1 - clamp(k * 2));
                glow.fillStyle = rgba(glowColour, 1);
                glow.fillText(g, 0, 0);
                glow.restore();
            }
        });
    };

    const ghostWord = (a, line, f, W, H, colour = 'bone', alpha = 0.055) => {
        const words = wordsOf(line).filter(w => w.core);
        const ki = keyWord(line);
        const w = words[Math.max(0, Math.min(words.length - 1, ki))] || words[0];
        if (!w) return;
        const text = display(w.core, isLatin(line.fullText));
        a.save();
        a.font = font('sans', H * 0.78, 900);
        a.textAlign = 'left';
        a.globalAlpha = alpha * lineIn(f, line);
        a.fillStyle = rgba(colour, 1);
        a.fillText(text, -W * 0.06 - f.lt * 14, H * 0.86);
        a.restore();
    };

    register('kinetic', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
uniform float uT; uniform float uWash; uniform vec3 uWashCol; uniform float uLines; uniform float uWarp;
void main() {
    vec2 px = fragPx();
    vec3 col = vec3(0.004, 0.004, 0.008);
    // 超空间流线：从画面中心放射出去的细线段
    vec2 d = px - uRes / uScale * 0.5;
    float r = length(d);
    float an = (atan(d.y, d.x) / 6.2831 + 0.5) * 180.0;
    float id = floor(an);
    float h = hash12(vec2(id, 3.0));
    float lane = abs(fract(an) - 0.5) * r * 0.035;
    float dash = fract(r / (260.0 + 380.0 * h) - uT * (0.5 + h) - h * 7.0);
    float streak = step(0.72, h) * (1.0 - smoothstep(0.0, 0.9, lane)) * smoothstep(0.55, 1.0, dash) * smoothstep(60.0, 420.0, r);
    col += mix(vec3(0.55, 0.85, 1.0), vec3(1.0, 0.45, 0.7), step(0.5, hash12(vec2(id, 9.0)))) * streak * uWarp;
    float scan = 0.5 + 0.5 * sin(px.y * 3.14159 / 2.0);
    col += vec3(0.002, 0.0025, 0.004) * scan * uLines;
    // 大格子
    vec2 g = 60.0 - abs(mod(px + vec2(uT * 12.0, 0.0), 120.0) - 60.0);
    col += vec3(0.012, 0.015, 0.025) * pxLine(min(g.x, g.y), 1.0);
    col += uWashCol * uWash * (0.4 + 0.6 * vUv.y);
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 }, uWash: { value: 0 }, uWashCol: { value: new eng.T.Vector3() }, uLines: { value: 1 }, uWarp: { value: 0 } });
        const PALS = ['bone', 'pink', 'cyan'];
        return {
            render(f, out) {
                const { W, H, t } = f;
                const impact = f.audio.impact;
                // 大字只跟着真正开唱的句子走：下一句还没开口时，上一句的最后一个词留着
                let line = null;
                for (const l of f.shot) if (t >= l.startTime - 0.05) line = l;
                if (!line) line = f.line;
                const words = line ? wordsOf(line).filter(w => w.core) : [];
                let cur = -1;
                words.forEach((w, i) => { if (t >= w.start - 0.06) cur = i; });
                const curW = words[cur];
                const slam = curW ? prog(t, curW.start - 0.06, curW.start + 0.16, ease.outExpo) : 1;
                const wash = curW ? (1 - prog(t, curW.start, curW.start + 0.35)) * 0.06 : 0;
                bg.set({ uT: t, uWash: wash + impact * 0.05, uWashCol: linear('#ff5a9b'), uLines: 1, uWarp: 0.55 + impact * 0.8 }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                const poster = f.entry.variant === 1;
                // 底层巨字：这句的重词，出血到画外，透明度很低，慢慢漂
                if (line && words.length) ghostWord(a, line, f, W, H);
                // 左对齐那版：右边飞起来的 Nova（插画在才画）
                if (poster && ctx.art?.flyFull?.ready) {
                    const fly = figure(ctx, eng, 'flyFull', 'full', FULL).art;
                    if (fly) {
                        const h = H * 0.86, w = h * fly.w / fly.h;
                        const rise = prog(f.lt, 0, Math.max(2, f.entry.end - f.entry.start), ease.outCubic);
                        drawCel(a, b, fly, W * 0.74 - w / 2, H * 0.12 + (1 - rise) * H * 0.1 + Math.sin(t * 0.8) * 6, w, h, { glow: 0.7 });
                    }
                }
                if (line && words.length) {
                    const key = keyWord(line);
                    const upper = isLatin(line.fullText);
                    // 现在这个词：大
                    if (curW) {
                        const text = display(curW.core, upper);
                        const isKey = words.indexOf(curW) === key || words.length === 1;
                        const big = fit(a, text, 'display', 900, W * (poster ? 0.62 : 0.84), isKey ? 330 : 270, 60);
                        const x = poster ? W * 0.08 : W / 2;
                        const y = poster ? H * 0.66 : H * 0.6;
                        const colKey = isKey ? 'pink' : PALS[(cur + f.entry.index) % 2 === 0 ? 0 : 2];
                        glyphs(a, isKey ? b : null, text, curW, t, { x, y, big, align: poster ? 'left' : 'center', colour: colKey, family: 'display' });
                        // 之前的词：堆在上面，小
                        let yy = y - big * 0.95;
                        for (let i = cur - 1, n = 0; i >= 0 && n < 4; i -= 1, n += 1) {
                            const s = display(words[i].core, upper);
                            const sz = Math.max(28, big * (0.34 - n * 0.06));
                            a.save();
                            a.font = font('sans', sz, 800);
                            a.textAlign = poster ? 'left' : 'center';
                            a.globalAlpha = 0.75 - n * 0.16;
                            a.fillStyle = rgba(i === key ? 'pink' : 'bone', 1);
                            a.fillText(s, x, yy);
                            a.restore();
                            yy -= sz * 1.12;
                        }
                    }
                    // 底下整句字幕 + 进度
                    const sub = display(line.fullText, upper);
                    a.save();
                    a.font = font('mono', 18, 500);
                    a.textAlign = 'center';
                    a.fillStyle = rgba('bone', 0.55);
                    a.fillText(fitStr(a, sub, W * 0.7), W / 2, H * 0.8);
                    const tr = translationOf(line);
                    if (tr) { a.font = font('sans', 18, 500); a.fillStyle = rgba('bone', 0.4); a.fillText(fitStr(a, tr, W * 0.7), W / 2, H * 0.8 + 28); }
                    a.restore();
                    const lp = clamp((t - line.startTime) / Math.max(0.3, line.endTime - line.startTime));
                    hud.rule(a, W * 0.3, H * 0.8 - 30, W * 0.7, rgba('bone', 0.12));
                    hud.rule(a, W * 0.3, H * 0.8 - 30, W * 0.3 + W * 0.4 * lp, rgba('pink', 0.9), 2);
                }
                hud.cropMarks(a, W, H, { colour: rgba('bone', 0.3) });
                hud.label(a, hud.timecode(t), W - 60, 74, { size: 13, align: 'right', colour: rgba('bone', 0.45) });
                hud.label(a, `${String(f.entry.kind).toUpperCase()} / ${String(f.entry.index).padStart(2, '0')}`, 60, 74, { size: 13, colour: rgba('pink', 0.8) });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 2.0 });
                return { bloom: 0.6, ca: 0.15 + (1 - slam) * 1.2 + impact * 0.6, vignette: 0.45, shake: (1 - slam) * 4 };
            }
        };
    });

    /* ───────────── 纸张手写 paper ───────────── */

    register('paper', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
uniform vec3 uPaper; uniform vec3 uDesk; uniform vec4 uSheet; uniform float uRot; uniform float uT;
void main() {
    vec2 px = fragPx();
    // 桌面：深色木纹
    float grain = fbm(vec2(px.x * 0.004, px.y * 0.06));
    vec3 col = uDesk * (0.75 + 0.5 * grain);
    // 纸（旋转矩形）
    vec2 c = (uSheet.xy + uSheet.zw) * 0.5;
    vec2 h = (uSheet.zw - uSheet.xy) * 0.5;
    vec2 p = px - c;
    float cs = cos(-uRot), sn = sin(-uRot);
    p = vec2(cs * p.x - sn * p.y, sn * p.x + cs * p.y);
    vec2 q = abs(p) - h;
    float d = max(q.x, q.y);
    // 投影
    float sh = 1.0 - smoothstep(-10.0, 40.0, d - 6.0);
    col *= 1.0 - 0.45 * sh;
    float inside = 1.0 - smoothstep(-0.6 / uScale, 0.6 / uScale, d);
    float fib = fbm(p * 0.035) * 0.6 + fbm(p * 0.2) * 0.4;
    vec3 paper = uPaper * (0.93 + 0.09 * fib);
    paper *= 1.0 - 0.06 * smoothstep(-160.0, 0.0, d);
    col = mix(col, paper, inside);
    gl_FragColor = vec4(col, 1.0);
}`, { uPaper: { value: new eng.T.Vector3() }, uDesk: { value: new eng.T.Vector3() }, uSheet: { value: new eng.T.Vector4() }, uRot: { value: 0 }, uT: { value: 0 } });
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const rot = -0.022 + 0.01 * Math.sin(f.entry.index);
                const push = 1 + 0.03 * f.p;
                const sw = Math.min(W * 0.78, H * 1.2) * push, sh = H * 0.84 * push;
                const scx = W / 2 + Math.sin(lt * 0.25) * 6, scy = H / 2 + 10;
                bg.set({ uPaper: linear('#efe7d6'), uDesk: linear('#2a1a12'), uSheet: [scx - sw / 2, scy - sh / 2, scx + sw / 2, scy + sh / 2], uRot: rot, uT: t }).render(out);
                const [la] = eng.layers;
                const a = la.clear();
                a.save();
                a.translate(scx, scy);
                a.rotate(rot);
                a.translate(-sw / 2, -sh / 2);
                const m = 56;
                const ink = 'rgba(28,30,52,0.92)';
                const faint = 'rgba(40,40,60,0.45)';
                // 页眉
                a.fillStyle = ink;
                a.font = font('sans', 34, 900);
                a.fillText('航行日志', m, m + 30);
                a.font = font('mono', 13, 500);
                a.fillStyle = faint;
                a.fillText('VOYAGE LOG  ·  FORM 07-N  ·  NOVA', m + 160, m + 26);
                a.textAlign = 'right';
                a.fillText(`No. ${String(f.entry.index + 1).padStart(4, '0')}`, sw - m, m + 26);
                a.textAlign = 'left';
                a.fillStyle = 'rgba(28,30,52,0.85)';
                a.fillRect(m, m + 48, sw - m * 2, 2);
                a.fillRect(m, m + 54, sw - m * 2, 0.8);
                // 栏位
                // 前面已经写好的两行也在纸上（墨色淡一点），这一镜的句子接着往下写
                const earlier = (f.prevLines || []).slice(0, Math.max(0, 4 - f.shot.length)).reverse();
                const fields = earlier.concat(f.shot);
                const top = m + 110;
                const rowH = Math.min(132, (sh - top - 170) / Math.max(3, fields.length));
                // 左边红色页边线、装订孔
                a.fillStyle = 'rgba(200,40,80,0.35)';
                a.fillRect(m - 18, m + 70, 1.2, sh - m * 2 - 90);
                a.fillStyle = 'rgba(42,26,18,0.55)';
                for (let i = 0; i < 3; i += 1) { a.beginPath(); a.arc(22, sh * (0.25 + i * 0.25), 7, 0, Math.PI * 2); a.fill(); }
                // 右上角：航线草图（随镜头号变化的星点和虚线）
                {
                    const R = E.rng(f.entry.index * 7 + 3);
                    const bx = sw - m - 260, by = m + 74, bw = 240, bh = 118;
                    a.strokeStyle = 'rgba(40,40,70,0.3)'; a.lineWidth = 1; a.strokeRect(bx, by, bw, bh);
                    for (let gx = 1; gx < 6; gx += 1) hud.rule(a, bx + bw * gx / 6, by, bx + bw * gx / 6, 'rgba(0,0,0,0)');
                    a.setLineDash([4, 5]); a.strokeStyle = 'rgba(28,30,70,0.6)'; a.lineWidth = 1.4; a.beginPath();
                    const pts = [];
                    for (let k = 0; k < 6; k += 1) pts.push([bx + 16 + (bw - 32) * k / 5, by + 20 + R() * (bh - 40)]);
                    const draw = prog(lt, 0.2, 2.5, ease.inOutSine) * (pts.length - 1);
                    pts.forEach(([px, py], k) => { if (k <= draw) (k ? a.lineTo(px, py) : a.moveTo(px, py)); });
                    a.stroke(); a.setLineDash([]);
                    pts.forEach(([px, py], k) => {
                        if (k > draw) return;
                        a.fillStyle = k === pts.length - 1 ? '#c8284f' : 'rgba(28,30,70,0.8)';
                        a.beginPath(); a.arc(px, py, k === pts.length - 1 ? 4.5 : 2.6, 0, Math.PI * 2); a.fill();
                    });
                    a.font = font('mono', 11, 500); a.fillStyle = faint;
                    a.fillText(`ROUTE ${String(f.entry.index).padStart(2, '0')}  ·  ${(10 + R() * 50).toFixed(3)}N ${(R() * 180).toFixed(3)}E`, bx, by + bh + 18);
                }
                fields.forEach((line, i) => {
                    const y = top + i * rowH;
                    a.font = font('mono', 12, 600);
                    a.fillStyle = faint;
                    a.fillText(`${String(i + 1).padStart(2, '0')}  /  ENTRY`, m, y + 4);
                    a.fillStyle = 'rgba(40,40,70,0.25)';
                    a.fillRect(m, y + rowH * 0.72, sw - m * 2, 1);
                    // 手写：按唱的进度揭开
                    const words = wordsOf(line);
                    const text = line.fullText;
                    const size = fit(a, text, 'kai', 500, sw - m * 2 - 20, Math.min(58, rowH * 0.42), 22);
                    a.font = font('kai', size, 500);
                    const full = a.measureText(text).width;
                    let shown = 0;
                    if (t >= line.startTime) {
                        let acc = 0;
                        for (const w of words) {
                            const ww = a.measureText(w.text).width;
                            shown = acc + ww * ease.inOutSine(sung(w, t));
                            if (t < w.end) break;
                            acc += ww;
                            shown = acc;
                        }
                    }
                    if (shown > 0) {
                        a.save();
                        a.beginPath(); a.rect(m + 10, y + 8, Math.min(full, shown) + 6, rowH * 0.72); a.clip();
                        a.fillStyle = 'rgba(20,26,70,0.9)';
                        a.fillText(text, m + 12, y + rowH * 0.62);
                        a.restore();
                        // 笔尖
                        if (shown < full && t < line.endTime) {
                            a.fillStyle = 'rgba(20,26,70,0.7)';
                            a.beginPath(); a.arc(m + 12 + shown, y + rowH * 0.62 - size * 0.2, 2.5, 0, Math.PI * 2); a.fill();
                        }
                    }
                    const tr = translationOf(line);
                    if (tr && t > line.startTime + 0.4) {
                        a.font = font('mono', 13, 500);
                        a.fillStyle = `rgba(40,40,60,${0.55 * prog(t, line.startTime + 0.4, line.startTime + 1.0)})`;
                        a.fillText(fitStr(a, tr, sw - m * 2 - 30), m + 14, y + rowH * 0.72 + 20);
                    }
                    // 勾选框：唱完打勾
                    const bx = sw - m - 18, by = y - 8;
                    a.strokeStyle = faint; a.lineWidth = 1.2; a.strokeRect(bx, by, 16, 16);
                    const tick = prog(t, line.endTime - 0.1, line.endTime + 0.25);
                    if (tick > 0) {
                        a.strokeStyle = 'rgba(200,40,80,0.9)'; a.lineWidth = 2.4; a.beginPath();
                        a.moveTo(bx + 3, by + 8); a.lineTo(bx + 3 + 4 * Math.min(1, tick * 2), by + 8 + 5 * Math.min(1, tick * 2));
                        if (tick > 0.5) a.lineTo(bx + 7 + 9 * (tick - 0.5) * 2, by + 13 - 14 * (tick - 0.5) * 2);
                        a.stroke();
                    }
                });
                // 页脚
                a.font = font('mono', 11, 500);
                a.fillStyle = faint;
                a.fillText(`${(f.track.title || '').slice(0, 40)}  ·  ${hud.timecode(t)}`, m, sh - m + 6);
                hud.barcode(a, sw - m - 150, sh - m - 10, 150, 18, f.entry.index * 3 + 1, 'rgba(28,30,52,0.6)');
                // 贴纸：Nova Q 版
                const chibi = ctx.art?.chibi;
                if (chibi?.ready) {
                    const st = prog(lt, 0.5, 0.75, ease.outBack);
                    const s = 190 * (1.4 - 0.4 * st);
                    const cx = sw - m - 120, cy = sh - m - 150;
                    a.save();
                    a.globalAlpha = Math.min(1, st * 2);
                    a.translate(cx, cy); a.rotate(0.12);
                    a.shadowColor = 'rgba(0,0,0,0.25)'; a.shadowBlur = 8; a.shadowOffsetY = 3;
                    a.fillStyle = '#fff';
                    roundRect(a, -s / 2 - 8, -s / 2 - 8, s + 16, s + 16, 18); a.fill();
                    a.shadowColor = 'transparent';
                    a.drawImage(chibi.img, -s / 2, -s / 2, s, s);
                    a.restore();
                }
                // 红章：这一镜唱完盖上
                const last = f.shot[f.shot.length - 1];
                if (last) {
                    const k = prog(t, last.endTime + 0.1, last.endTime + 0.35, ease.outBack);
                    if (k > 0) {
                        a.save();
                        a.translate(m + 120, sh - m - 70); a.rotate(-0.25);
                        a.scale(1.5 - 0.5 * k, 1.5 - 0.5 * k);
                        a.globalAlpha = Math.min(1, k * 1.5) * 0.8;
                        a.strokeStyle = '#c8284f'; a.lineWidth = 3;
                        a.beginPath(); a.arc(0, 0, 44, 0, Math.PI * 2); a.stroke();
                        a.beginPath(); a.arc(0, 0, 37, 0, Math.PI * 2); a.lineWidth = 1; a.stroke();
                        a.fillStyle = '#c8284f'; a.font = font('narrow', 20, 700); a.textAlign = 'center';
                        a.fillText('NOVA', 0, 7);
                        a.restore();
                    }
                }
                a.restore();
                eng.comp(la.upload(), out);
                return { bloom: 0.15, threshold: 1.4, halation: 0.04, vignette: 0.7, grain: 0.45, ca: 0.05 };
            }
        };
    });

    // 按歌词挑 Nova 的表情
    const EXPRESSIONS = ['happy', 'calm', 'thinking', 'shy', 'curious', 'excited', 'affectionate', 'surprised'];
    const expressionOf = (line) => {
        const s = String(line?.fullText || '');
        if (/[?？]|为什么|怎么|是否|吗|why|how|what/i.test(s)) return 'curious';
        if (/泪|哭|痛|伤|离开|再见|告别|孤单|寂寞|cry|tear|goodbye|alone|lonely/i.test(s)) return 'sad';
        if (/爱|喜欢|想你|拥抱|love|heart|hold/i.test(s)) return 'affectionate';
        if (/[!！]|飞|跑|冲|燃|fly|run|fire/i.test(s)) return 'excited';
        if (/梦|星|夜|月|dream|star|night|moon/i.test(s)) return 'calm';
        return EXPRESSIONS[(line?.index ?? 0) % 4];
    };

    const roundRect = (c, x, y, w, h, r) => {
        c.beginPath();
        c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    };

    global.MusicStageMvPlates = Object.freeze({
        register, registry, get: id => registry.get(id),
        util: Object.freeze({ cel, figure, drawCel, typeWords, splitRows, rowsFit, plateFrame, starRain, drawLine, keyWord, lineIn, translationOf, display, sung, fitStr, roundRect, neon, solid, nightBg, BUST, FULL, NEON_STOPS, rng, hash, glyphs, ghostWord, expressionOf, EXPRESSIONS })
    });
})(window);
