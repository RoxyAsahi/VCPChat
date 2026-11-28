/*
 * 映画（mv）舞台的分镜库（三）：Q 版卡片堆（cards）、示波器（scope）。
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

})(window);
