/*
 * 映画（mv）舞台的分镜库（三）：Q 版卡片堆（cards）、示波器（scope）、雪花（snowflake）、湖面（lake）。
 * 约定同 mv-plates.js。
 */
(function (global) {
    'use strict';

    const E = global.MusicStageMvEngine;
    const P = global.MusicStageMvPlates;
    const { clamp, ease, prog, rgba, font, hud, wordsOf, fit, isLatin, linear } = E;
    const { keyWord, translationOf, display, fitStr, roundRect, sung, expressionOf } = P.util;

    /* ───────────── Q 版卡片堆 cards ───────────── */

    P.register('cards', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(30, 16 / 9, 0.1, 100);
        const CW = 768, CH = 400;
        const N = 4;
        const cards = [];
        for (let i = 0; i < N; i += 1) {
            const canvas = document.createElement('canvas');
            canvas.width = CW; canvas.height = CH;
            const tex = new T.CanvasTexture(canvas);
            tex.colorSpace = T.SRGBColorSpace;
            tex.premultiplyAlpha = true;
            tex.generateMipmaps = false;
            tex.minFilter = T.LinearFilter;
            const mat = new T.ShaderMaterial({
                transparent: true, depthWrite: false, side: T.DoubleSide,
                blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
                uniforms: { tMap: { value: tex }, uGain: { value: 1 }, uFade: { value: 1 } },
                vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
                fragmentShader: `
uniform sampler2D tMap; uniform float uGain; uniform float uFade; varying vec2 vUv;
void main() { vec4 c = texture2D(tMap, vUv); gl_FragColor = vec4(c.rgb * uGain, c.a) * uFade; }`
            });
            const geo = new T.PlaneGeometry(3.2, 3.2 * CH / CW);
            const mesh = new T.Mesh(geo, mat);
            scene.add(mesh);
            [tex, mat, geo].forEach(eng.track);
            cards.push({ canvas, g: canvas.getContext('2d'), tex, mat, mesh, key: '' });
        }

        // 画一张卡：深色玻璃底、青边、左边 Q 版 Nova、右边这句词
        const paint = (card, line, t, active, slot) => {
            const expr = expressionOf(line);
            const rec = ctx.chibi?.(expr);
            const sungKey = active ? Math.round(t * 30) : -1;
            const key = `${line?.index}|${expr}|${rec?.ready ? 1 : 0}|${sungKey}|${slot}`;
            if (card.key === key) return;
            card.key = key;
            const g = card.g;
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.clearRect(0, 0, CW, CH);
            roundRect(g, 6, 6, CW - 12, CH - 12, 26);
            const bg = g.createLinearGradient(0, 0, CW, CH);
            bg.addColorStop(0, 'rgba(22,24,44,0.92)'); bg.addColorStop(1, 'rgba(36,20,46,0.92)');
            g.fillStyle = bg; g.fill();
            g.lineWidth = 3; g.strokeStyle = active ? 'rgba(126,240,255,0.95)' : 'rgba(126,240,255,0.35)'; g.stroke();
            // 顶部小条
            g.fillStyle = active ? 'rgba(255,90,155,0.9)' : 'rgba(255,90,155,0.35)';
            g.fillRect(36, 30, 80, 6);
            g.font = font('mono', 18, 500); g.fillStyle = 'rgba(239,232,220,0.5)';
            g.fillText(`${String((line?.index ?? 0) + 1).padStart(3, '0')} · ${expr.toUpperCase()}`, 130, 40);
            if (rec?.ready) {
                const s = CH * 0.78;
                g.save();
                roundRect(g, 30, CH - s - 30, s, s, 20); g.clip();
                g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(30, CH - s - 30, s, s);
                g.drawImage(rec.img, 30, CH - s - 30, s, s);
                g.restore();
            }
            if (line) {
                const x = CH * 0.78 + 60, maxW = CW - x - 36;
                const upper = isLatin(line.fullText);
                const text = display(line.fullText, upper);
                const lines = wrapTwo(g, text, maxW, 54);
                const words = wordsOf(line);
                const k = keyWord(line);
                lines.rows.forEach((row, r) => {
                    g.font = font('sans', lines.size, 850);
                    g.fillStyle = 'rgba(239,232,220,0.25)';
                    g.fillText(row, x, 150 + r * lines.size * 1.2);
                });
                if (active) {
                    // 已唱部分：按词重画一遍亮色
                    let shown = 0;
                    words.forEach((w) => { shown += Math.round(w.text.length * sung(w, t)); });
                    let left = shown;
                    lines.rows.forEach((row, r) => {
                        const n = Math.min(row.length, left);
                        left -= n;
                        if (n <= 0) return;
                        g.font = font('sans', lines.size, 850);
                        g.fillStyle = 'rgba(239,232,220,1)';
                        g.fillText(row.slice(0, n), x, 150 + r * lines.size * 1.2);
                    });
                    void k;
                } else if (line.endTime < t) {
                    g.font = font('sans', lines.size, 850);
                    lines.rows.forEach((row, r) => { g.fillStyle = 'rgba(239,232,220,0.6)'; g.fillText(row, x, 150 + r * lines.size * 1.2); });
                }
                const tr = translationOf(line);
                if (tr) { g.font = font('sans', 22, 500); g.fillStyle = 'rgba(239,232,220,0.45)'; g.fillText(fitStr(g, tr, maxW), x, CH - 60); }
            }
            card.tex.needsUpdate = true;
        };

        const bg = new eng.Pass(`
uniform float uT;
void main() {
    vec2 px = fragPx();
    vec3 col = mix(vec3(0.02, 0.012, 0.035), vec3(0.06, 0.02, 0.06), vUv.x);
    vec2 g = 40.0 - abs(mod(px, 80.0) - 40.0);
    col += vec3(0.03, 0.02, 0.05) * pxLine(min(g.x, g.y), 1.0);
    float d = length((px - uRes / uScale * vec2(0.6, 0.45)) / 700.0);
    col += vec3(0.06, 0.015, 0.045) * exp(-d * d * 2.0);
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 } });

        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                bg.set({ uT: t }).render(out);
                camera.aspect = W / H;
                camera.setViewOffset(W, H, -W * 0.08, 0, W, H);
                camera.updateProjectionMatrix();
                camera.position.set(-3.6 + Math.sin(t * 0.15) * 0.3, 1.2, 7.5 - f.p * 0.6);
                camera.lookAt(0.6, 0, -1.5);
                // 镜头里的句子，当前句在最前面；之前唱过的往后、往上排
                const shot = f.shot.length ? f.shot : (f.line ? [f.line] : []);
                let cur = 0;
                shot.forEach((l, i) => { if (t >= l.startTime - 0.35) cur = i; });
                const list = [];
                for (let i = 0; i < N; i += 1) {
                    const li = cur - i;
                    const line = li >= 0 ? shot[li] : (f.prevLines?.[-li - 1] || null);
                    list.push(line);
                }
                const switchK = shot[cur] ? prog(t, shot[cur].startTime - 0.35, shot[cur].startTime + 0.25, ease.outCubic) : 1;
                cards.forEach((card, i) => {
                    const line = list[i];
                    card.mesh.visible = Boolean(line);
                    if (!line) return;
                    paint(card, line, t, i === 0, i);
                    const depth = i - (1 - switchK);
                    const enter = prog(lt, 0.1 + i * 0.12, 0.7 + i * 0.12, ease.outBack);
                    card.mesh.position.set(0.9 - depth * 0.35, -0.35 + depth * 0.62, -depth * 1.5);
                    card.mesh.rotation.set(-0.12, 0.42, 0.05);
                    card.mesh.scale.setScalar(Math.max(0.01, enter));
                    card.mat.uniforms.uGain.value = i === 0 ? 1.15 : 0.9;
                    card.mat.uniforms.uFade.value = clamp(1 - Math.max(0, depth - 2.2)) * (i === 0 ? 1 : 0.85);
                    card.mesh.renderOrder = N - i;
                });
                eng.render3d(scene, camera, out);
                camera.clearViewOffset();
                const [la] = eng.layers;
                const a = la.clear();
                hud.cropMarks(a, W, H, { colour: rgba('cyan', 0.35) });
                hud.label(a, 'NOVA  /  LOG CARDS', 60, 74, { size: 13, colour: rgba('cyan', 0.8) });
                hud.label(a, hud.timecode(t), W - 60, 74, { size: 13, align: 'right', colour: rgba('bone', 0.5) });
                const line = shot[cur];
                if (line) {
                    // 左下角关键词，大字
                    const k = keyWord(line);
                    const kw = k >= 0 ? display(wordsOf(line)[k].core, isLatin(line.fullText)) : '';
                    if (kw) {
                        const s = fit(a, kw, 'sans', 900, W * 0.3, 120, 36);
                        a.font = font('sans', s, 900);
                        a.fillStyle = rgba('pink', 0.9 * prog(t, line.startTime, line.startTime + 0.4));
                        a.fillText(kw, 70, H - 140);
                    }
                }
                eng.comp(la.upload(), out);
                return { bloom: 0.6, halation: 0.15, ca: 0.2 + f.audio.impact, vignette: 0.55 };
            }
        };
    });

    // 最多两行，字号自适应
    const wrapTwo = (g, text, maxW, maxSize) => {
        for (let size = maxSize; size >= 24; size -= 2) {
            g.font = font('sans', size, 850);
            if (g.measureText(text).width <= maxW) return { size, rows: [text] };
            const rows = E.wrap(g, text, maxW);
            if (rows.length <= 2) return { size, rows };
        }
        g.font = font('sans', 24, 850);
        const rows = E.wrap(g, text, maxW);
        return { size: 24, rows: rows.length > 2 ? [rows[0], fitStr(g, rows.slice(1).join(''), maxW)] : rows };
    };

    /* ───────────── 示波器 scope ───────────── */

    P.register('scope', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
void main() {
    vec2 px = fragPx();
    vec3 col = vec3(0.012, 0.014, 0.022);
    vec2 g = 30.0 - abs(mod(px, 60.0) - 30.0);
    col += vec3(0.01, 0.02, 0.03) * pxLine(min(g.x, g.y), 1.0);
    gl_FragColor = vec4(col, 1.0);
}`, {});
        const smooth = new Float32Array(96);
        let lastT = null;
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                bg.set({}).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                const x0 = W * 0.16, x1 = W * 0.84, cy = H * 0.5, amp = H * 0.16;
                const open = prog(lt, 0, 0.8, ease.outCubic);
                // 框
                a.strokeStyle = rgba('bone', 0.25); a.lineWidth = 1;
                a.strokeRect(x0, cy - amp * 1.6, (x1 - x0), amp * 3.2);
                hud.ticks(a, x0, cy + amp * 1.6, x1, 60, 5, rgba('bone', 0.25));
                hud.rule(a, x0, cy, x1, rgba('bone', 0.12));
                // 频谱当波形：按位置混几个正弦，静音时是一条平线
                const spec = f.audio.spectrum || [];
                const dt = lastT === null ? 0 : Math.abs(t - lastT);
                lastT = t;
                const n = smooth.length;
                for (let i = 0; i < n; i += 1) {
                    const v = spec.length ? Number(spec[Math.floor(i / n * spec.length * 0.7)]) || 0 : 0;
                    smooth[i] += (v - smooth[i]) * (dt > 0.5 || dt === 0 ? 1 : 1 - Math.exp(-dt * 12));
                }
                const pts = [];
                const steps = 360;
                for (let s = 0; s <= steps; s += 1) {
                    const u = s / steps;
                    const env = Math.sin(Math.PI * u);
                    let y = 0;
                    for (let k = 0; k < 6; k += 1) {
                        const m = smooth[Math.min(n - 1, k * 12 + 2)] || 0;
                        y += Math.sin(u * (6 + k * 9) * Math.PI + t * (2 + k) + k) * m / (1 + k * 0.4);
                    }
                    y = y * 0.6 + Math.sin(u * 14 + t * 1.3) * 0.04;
                    pts.push([x0 + (x1 - x0) * u * open, cy - y * amp * env]);
                }
                b.lineWidth = 2.5; b.strokeStyle = rgba('cyan', 0.95);
                b.beginPath(); pts.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y))); b.stroke();
                // 粉色十字：跟着最高点
                let hi = pts[0];
                pts.forEach(p => { if (p[1] < hi[1]) hi = p; });
                b.strokeStyle = rgba('pink', 0.9); b.lineWidth = 2;
                b.beginPath(); b.moveTo(hi[0] - 18, hi[1] - 18); b.lineTo(hi[0] + 18, hi[1] + 18); b.moveTo(hi[0] + 18, hi[1] - 18); b.lineTo(hi[0] - 18, hi[1] + 18); b.stroke();
                hud.label(a, 'SIGNAL  /  ' + (f.entry.kind === 'interlude' ? 'INTERLUDE' : String(f.entry.kind).toUpperCase()), x0, cy - amp * 1.6 - 14, { size: 13, colour: rgba('cyan', 0.8) });
                hud.label(a, hud.timecode(t), x1, cy - amp * 1.6 - 14, { size: 13, align: 'right', colour: rgba('bone', 0.5) });
                const line = f.line;
                a.textAlign = 'center';
                if (line) {
                    const tr = translationOf(line);
                    const size = fit(a, line.fullText, 'serif', 400, (x1 - x0) * 0.9, 40, 18, 'italic');
                    a.font = font('serif', size, 400, 'italic');
                    a.fillStyle = rgba('bone', 0.85 * prog(t, line.startTime - 0.3, line.startTime + 0.3));
                    a.fillText(line.fullText, W / 2, cy + amp * 1.6 + 60);
                    if (tr) { a.font = font('sans', 18, 500); a.fillStyle = rgba('bone', 0.45); a.fillText(fitStr(a, tr, x1 - x0), W / 2, cy + amp * 1.6 + 92); }
                } else {
                    a.font = font('serif', 30, 400, 'italic');
                    a.fillStyle = rgba('bone', 0.6);
                    a.fillText(f.track.title || '', W / 2, cy + amp * 1.6 + 60);
                }
                a.textAlign = 'left';
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.8 });
                return { bloom: 0.7, ca: 0.15, vignette: 0.5 };
            }
        };
    });

    /* ───────────── 雪花 snowflake（青粉两色的分形枝从中心长出来，左边小字 + 巨字一个个填满） ───────────── */

    // 一根主枝：沿途两侧长小枝，小枝再长一层；返回线段（按离中心的距离排好，好逐段画出来）
    const flakeSegments = (seed) => {
        const R = P.util.rng(seed);
        const segs = [];
        const grow = (x, y, ang, len, depth, d0) => {
            const x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
            segs.push({ x0: x, y0: y, x1, y1, d0, d1: d0 + len, depth });
            if (depth >= 3) return;
            const n = depth === 0 ? 4 : 2;
            for (let i = 1; i <= n; i += 1) {
                const u = i / (n + 1) + (R() - 0.5) * 0.08;
                const bx = x + (x1 - x) * u, by = y + (y1 - y) * u;
                const spread = 0.9 + (R() - 0.5) * 0.3;
                const l = len * (0.42 - depth * 0.06) * (1 - u * 0.5) * (0.85 + R() * 0.3);
                grow(bx, by, ang + spread, l, depth + 1, d0 + len * u);
                grow(bx, by, ang - spread, l, depth + 1, d0 + len * u);
            }
        };
        grow(0, 0, 0, 1, 0, 0);
        return segs.sort((p, q) => p.d0 - q.d0);
    };

    P.register('snowflake', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
void main() {
    vec2 px = fragPx();
    vec3 col = vec3(0.012, 0.012, 0.02);
    vec2 g = 40.0 - abs(mod(px, 80.0) - 40.0);
    col += vec3(0.015, 0.01, 0.02) * pxLine(min(g.x, g.y), 1.0);
    gl_FragColor = vec4(col, 1.0);
}`, {});
        let cache = { key: null, segs: null };
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                bg.set({}).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                if (cache.key !== f.entry.index) cache = { key: f.entry.index, segs: flakeSegments(1000 + f.entry.index * 7) };
                const cx = W * 0.7, cy = H * 0.5, rad = H * 0.44;
                const dur = Math.max(3, f.entry.end - f.entry.start);
                const g = prog(lt, 0.1, Math.min(dur * 0.7, 5), ease.outCubic) * 1.25;
                const rot = t * 0.03;
                b.lineCap = 'round';
                for (let arm = 0; arm < 6; arm += 1) {
                    const c = arm % 2 ? 'pink' : 'cyan';
                    const ang = rot + arm * Math.PI / 3 - Math.PI / 2;
                    const ca = Math.cos(ang), sa = Math.sin(ang);
                    b.strokeStyle = rgba(c, 0.95);
                    cache.segs.forEach((sg) => {
                        if (sg.d0 > g) return;
                        const u = Math.min(1, (g - sg.d0) / Math.max(0.001, sg.d1 - sg.d0));
                        const ex = sg.x0 + (sg.x1 - sg.x0) * u, ey = sg.y0 + (sg.y1 - sg.y0) * u;
                        b.lineWidth = Math.max(1, 3 - sg.depth * 0.7);
                        b.beginPath();
                        b.moveTo(cx + (sg.x0 * ca - sg.y0 * sa) * rad, cy + (sg.x0 * sa + sg.y0 * ca) * rad);
                        b.lineTo(cx + (ex * ca - ey * sa) * rad, cy + (ex * sa + ey * ca) * rad);
                        b.stroke();
                    });
                }
                b.fillStyle = rgba('bone', 1); b.beginPath(); b.arc(cx, cy, 4 + f.audio.impact * 6, 0, Math.PI * 2); b.fill();
                const line = f.line;
                if (line) {
                    const k = P.util.lineIn(f, line);
                    const upper = isLatin(line.fullText);
                    const words = wordsOf(line);
                    let key = keyWord(line);
                    if (key < 0) key = 0;
                    // 中文句子：巨字只放最后几个字
                    if (!upper) key = Math.max(key, words.length - 4);
                    const pre = words.slice(0, key).map(w => w.text).join('').trim();
                    const big = words.slice(key);
                    const x = W * 0.035;
                    a.save();
                    a.globalAlpha = k;
                    a.font = font('mono', 13, 700);
                    a.fillStyle = rgba('cyan', 0.9);
                    if (pre) a.fillText(fitStr(a, display(pre, true), W * 0.5), x + 4, H * 0.38);
                    const bigText = big.map(w => display(w.text, upper)).join('');
                    const size = fit(a, bigText, 'display', 900, W * 0.62, H * 0.3, 40);
                    P.util.typeWords(a, big, t, x, H * 0.38 + size * 0.95, { size, fill: rgba('bone', 1), outline: rgba('bone', 0.4), upper });
                    a.restore();
                }
                P.util.plateFrame(a, f, W, H, { tag: 'CRYSTAL GROWTH', accent: 'cyan' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.2 });
                return { bloom: 0.6, halation: 0.05, ca: 0.25 + f.audio.impact, vignette: 0.55, threshold: 0.9 };
            }
        };
    });

    /* ───────────── 湖面 lake（平涂全身站在夜湖上，倒影、涟漪、两侧枝丫剪影、身后空心大字） ───────────── */

    P.register('lake', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const bg = new eng.Pass(`
uniform float uT; uniform float uHorizon;
void main() {
    vec2 px = fragPx();
    float hy = uHorizon;
    vec3 sky = mix(vec3(0.03, 0.035, 0.075), vec3(0.008, 0.009, 0.022), smoothstep(hy, 0.0, px.y));
    vec3 col = sky;
    if (px.y > hy) {
        float d = (px.y - hy) / (uRes.y / uScale - hy);
        col = mix(vec3(0.018, 0.024, 0.05), vec3(0.004, 0.005, 0.012), d);
        float w = sin(px.y * 0.9 - uT * 1.5 + sin(px.x * 0.01) * 3.0);
        col += vec3(0.05, 0.08, 0.14) * smoothstep(0.92, 1.0, w) * (1.0 - d);
    }
    col += vec3(0.25, 0.4, 0.6) * exp(-pow((px.y - hy) / 1.5, 2.0)) * 0.35;
    vec2 sc = floor(px / 3.0);
    col += vec3(0.7) * step(0.997, hash12(sc)) * step(px.y, hy) * 0.6;
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 }, uHorizon: { value: 500 } });
        const branches = (c, x, y, ang, len, depth, R) => {
            const x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
            c.lineWidth = Math.max(1, depth * 1.8);
            c.beginPath(); c.moveTo(x, y); c.lineTo(x1, y1); c.stroke();
            if (depth <= 0) return;
            branches(c, x1, y1, ang - 0.35 - R() * 0.3, len * (0.62 + R() * 0.15), depth - 1, R);
            branches(c, x1, y1, ang + 0.3 + R() * 0.3, len * (0.55 + R() * 0.15), depth - 1, R);
        };
        let ripples = [];
        let lastBeat = -1;
        void T;
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const hy = H * 0.74;
                bg.set({ uT: t, uHorizon: hy }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                const line = f.line;
                const k = line ? P.util.lineIn(f, line) : prog(lt, 0, 1);
                // 身后的空心大字
                if (line) {
                    const upper = isLatin(line.fullText);
                    let key = keyWord(line); if (key < 0) key = 0;
                    const word = display(wordsOf(line)[key].core, upper);
                    const size = fit(a, word, 'display', 900, W * 0.9, H * 0.42, 60);
                    a.save(); a.font = font('display', size, 900); a.textAlign = 'center';
                    a.lineWidth = 2.5; a.strokeStyle = rgba('bone', 0.5 * k);
                    a.strokeText(word, W * 0.5, hy - H * 0.06);
                    a.restore();
                }
                // 两侧枝丫剪影（固定随机，从画面上角垂下来）
                a.save(); a.strokeStyle = 'rgba(2,3,8,0.95)'; a.lineCap = 'round';
                branches(a, -20, H * 0.05, 0.25, W * 0.13, 6, P.util.rng(77));
                branches(a, W + 20, H * 0.02, Math.PI - 0.3, W * 0.12, 6, P.util.rng(91));
                a.restore();
                // 人物（平涂全身）+ 倒影
                const art = P.util.figure(ctx, eng, 'standFull', 'full', P.util.FULL).art;
                const fh = H * 0.66, fw = art ? fh * art.w / art.h : 0;
                const fx = W * 0.5 - fw / 2, fy = hy - fh + H * 0.012;
                if (art) {
                    a.save();
                    a.globalAlpha = 0.28;
                    const slices = 48;
                    for (let i = 0; i < slices; i += 1) {
                        const sy = art.canvas.height * (1 - (i + 1) / slices);
                        const sh = art.canvas.height / slices;
                        const dy = hy + (fh * i / slices) * 0.7;
                        const off = Math.sin(t * 2 + i * 0.6) * (1 + i * 0.15);
                        a.save(); a.translate(fx + off, dy); a.scale(1, -1);
                        a.drawImage(art.canvas, 0, sy, art.canvas.width, sh, 0, -fh * 0.7 / slices, fw, fh * 0.7 / slices);
                        a.restore();
                    }
                    a.restore();
                    P.util.drawCel(a, b, art, fx, fy, fw, fh, { glow: 0.55, tint: '#9fe8ff', alpha: prog(lt, 0, 0.8) });
                }
                // 涟漪：每拍从脚下荡开一圈
                const beat = Math.floor(t / 1.6);
                if (beat !== lastBeat) { ripples.push(t); lastBeat = beat; }
                ripples = ripples.filter(r0 => t - r0 < 5 && t >= r0);
                ripples.forEach((r0) => {
                    const u = (t - r0) / 5;
                    b.strokeStyle = rgba('cyan', 0.6 * (1 - u)); b.lineWidth = 1.5;
                    b.beginPath(); b.ellipse(W * 0.5, hy + 6, 40 + u * W * 0.4, (40 + u * W * 0.4) * 0.08, 0, 0, Math.PI * 2); b.stroke();
                });
                // 歌词：左下两行
                if (line) {
                    const upper = isLatin(line.fullText);
                    a.save(); a.globalAlpha = k;
                    const size = fit(a, display(line.fullText, upper), 'display', 900, W * 0.42, 52, 22);
                    P.util.typeWords(a, wordsOf(line), t, W * 0.035, H * 0.86, { size, fill: rgba('bone', 1), outline: rgba('bone', 0.35), upper });
                    a.restore();
                }
                P.util.plateFrame(a, f, W, H, { tag: 'STILL WATER', accent: 'cyan' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.4 });
                return { bloom: 0.5, halation: 0.05, vignette: 0.65, threshold: 1.0 };
            }
        };
    });

})(window);
