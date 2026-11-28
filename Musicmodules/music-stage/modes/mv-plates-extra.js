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

        // 画一格胶片：插画铺满（cover 裁切）、左上编号条、底部粗黑大字（唱到的填青色，没唱的空心）
        const ILL = ['bustFront', 'touchSnow', 'withCat', 'standFull', 'bustSide', 'runFull', 'flyFull'];
        const paint = (card, line, t, active, slot) => {
            const key0 = ILL[(line?.index ?? slot) % ILL.length];
            const fig = ctx.art?.[key0]?.ready ? P.util.figure(ctx, eng, key0, 'bust', P.util.BUST) : P.util.figure(ctx, eng, 'bustSide', 'bust', P.util.BUST);
            const art = fig.art;
            const sungKey = active ? Math.round(t * 30) : (line && line.endTime < t ? -2 : -1);
            const key = `${line?.index}|${key0}|${art ? 1 : 0}|${sungKey}|${slot}`;
            if (card.key === key) return;
            card.key = key;
            const g = card.g;
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.clearRect(0, 0, CW, CH);
            g.fillStyle = '#0b0e1c'; g.fillRect(6, 6, CW - 12, CH - 12);
            // 插画：按卡片比例 cover，人物偏右
            if (art) {
                const s = Math.max((CW - 12) / art.w, (CH - 12) / art.h * 0.95) * 1.05;
                const w = art.w * s, h = art.h * s;
                g.save(); g.beginPath(); g.rect(6, 6, CW - 12, CH - 12); g.clip();
                const bgG = g.createLinearGradient(0, 0, 0, CH); bgG.addColorStop(0, '#141a33'); bgG.addColorStop(1, '#070812');
                g.fillStyle = bgG; g.fillRect(6, 6, CW - 12, CH - 12);
                // 星点
                const R = P.util.rng((line?.index ?? 0) * 13 + 5);
                for (let i = 0; i < 40; i += 1) { g.fillStyle = `rgba(220,235,255,${0.2 + R() * 0.6})`; g.fillRect(R() * CW, R() * CH, 2, 2); }
                g.drawImage(art.canvas, CW * 0.62 - w / 2, 6 - h * 0.04, w, h);
                // 底部压暗，给字留位置
                const sh = g.createLinearGradient(0, CH * 0.5, 0, CH); sh.addColorStop(0, 'rgba(5,6,14,0)'); sh.addColorStop(1, 'rgba(5,6,14,0.85)');
                g.fillStyle = sh; g.fillRect(6, CH * 0.5, CW - 12, CH * 0.5);
                g.restore();
            }
            // 边框：外青粗线 + 内细线
            g.lineWidth = 6; g.strokeStyle = active ? 'rgba(126,240,255,1)' : 'rgba(126,240,255,0.55)'; g.strokeRect(6, 6, CW - 12, CH - 12);
            g.lineWidth = 1.5; g.strokeStyle = 'rgba(126,240,255,0.5)'; g.strokeRect(20, 20, CW - 40, CH - 40);
            // 编号条
            g.fillStyle = 'rgba(8,10,20,0.85)'; g.fillRect(28, 28, 300, 26);
            g.font = font('mono', 15, 700); g.fillStyle = 'rgba(239,232,220,0.9)';
            g.fillText(`L.${String((line?.index ?? 0) + 1).padStart(3, '0')}  //  ${String(expressionOf(line)).toUpperCase()} RESCUE`, 38, 47);
            if (line) {
                const upper = isLatin(line.fullText);
                const words = wordsOf(line);
                const text = words.map(w => display(w.text, upper)).join('');
                const size = Math.min(84, fit(g, text, 'display', 900, CW - 90, 84, 28));
                g.font = font('display', size, 900);
                const tw = g.measureText(text).width;
                let px = CW / 2 - tw / 2;
                const y = CH - 46;
                g.lineJoin = 'round';
                words.forEach((w) => {
                    const sTxt = display(w.text, upper);
                    const ww = g.measureText(sTxt).width;
                    const on = active ? sung(w, t) : (line.endTime < t ? 1 : 0);
                    g.lineWidth = 7; g.strokeStyle = 'rgba(5,6,14,0.9)'; g.strokeText(sTxt, px, y);
                    if (on > 0) { g.fillStyle = on >= 1 ? '#7ef0ff' : `rgba(126,240,255,${0.35 + on * 0.65})`; g.fillText(sTxt, px, y); }
                    else { g.lineWidth = 2; g.strokeStyle = 'rgba(126,240,255,0.7)'; g.strokeText(sTxt, px, y); }
                    px += ww;
                });
            }
            card.tex.needsUpdate = true;
        };

        const bg = new eng.Pass(`
void main() {
    vec2 px = fragPx();
    vec3 col = vec3(0.006, 0.007, 0.014);
    vec2 sc = floor(px / 3.0);
    col += vec3(0.6) * step(0.998, hash12(sc)) * 0.4;
    gl_FragColor = vec4(col, 1.0);
}`, {});
        // 塔的四根青色长线（穿过每格胶片的四个角）
        const wireGeo = new T.BufferGeometry();
        const wirePos = new Float32Array(4 * 2 * 3 + N * 8 * 3);
        wireGeo.setAttribute('position', new T.BufferAttribute(wirePos, 3));
        const wireMat = new T.LineBasicMaterial({ color: new T.Color('#41e2ff'), transparent: true, opacity: 0.55, depthWrite: false });
        const wires = new T.LineSegments(wireGeo, wireMat);
        scene.add(wires);
        [wireGeo, wireMat].forEach(eng.track);
        const corner = new T.Vector3();

        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                bg.set({}).render(out);
                camera.aspect = W / H;
                camera.setViewOffset(W, H, -W * 0.04, 0, W, H);
                camera.updateProjectionMatrix();
                // 从下往上仰看一座斜着的胶片塔，镜头慢慢往上爬
                const climb = f.p * 1.2;
                camera.position.set(-2.2 + Math.sin(t * 0.12) * 0.3, -2.6 + climb, 7.2);
                camera.lookAt(0.6, 0.6 + climb, -1);
                const shot = f.shot.length ? f.shot : (f.line ? [f.line] : []);
                let cur = 0;
                shot.forEach((l, i) => { if (t >= l.startTime - 0.35) cur = i; });
                // 前面唱过的、这一镜的、下一句连成一条胶片；当前句放在第二格
                let seq = f.lines && f.lines.length ? f.lines : null;
                let act;
                if (seq) {
                    const focus = shot[cur] || f.next || f.line;
                    act = Math.max(0, focus ? seq.findIndex(l => l.index === focus.index) : 0);
                } else {
                    const prev = (f.prevLines || []).slice().reverse();
                    seq = prev.concat(shot);
                    if (f.next && !seq.includes(f.next)) seq.push(f.next);
                    act = shot.length ? prev.length + cur : prev.length;
                }
                const list = [];
                for (let i = 0; i < N; i += 1) list.push(seq[act + i - 1] || null);
                const switchK = shot[cur] ? prog(t, shot[cur].startTime - 0.35, shot[cur].startTime + 0.25, ease.outCubic) : 1;
                let w = 0;
                const put = (v) => { wirePos[w++] = v.x; wirePos[w++] = v.y; wirePos[w++] = v.z; };
                const cornersOf = (mesh) => [[-1.6, -0.833], [1.6, -0.833], [1.6, 0.833], [-1.6, 0.833]].map(([x, y]) => mesh.localToWorld(corner.set(x, y, 0)).clone());
                const all = [];
                cards.forEach((card, i) => {
                    const line = list[i];
                    card.mesh.visible = Boolean(line) || i === 0;
                    const slot = i - 1 + (1 - switchK);
                    const enter = prog(lt, 0.05 + i * 0.1, 0.6 + i * 0.1, ease.outBack);
                    card.mesh.position.set(0.4 + slot * 0.55, slot * 1.95, -slot * 0.5);
                    card.mesh.rotation.set(-0.55, 0.32, 0.12);
                    card.mesh.scale.setScalar(Math.max(0.01, enter));
                    card.mesh.updateMatrixWorld();
                    all.push(cornersOf(card.mesh));
                    if (!line) { card.mat.uniforms.uFade.value = 0; return; }
                    paint(card, line, t, i === 1, i);
                    card.mat.uniforms.uGain.value = i === 1 ? 1.1 : 0.85;
                    card.mat.uniforms.uFade.value = clamp(1 - Math.abs(slot) * 0.12);
                    card.mesh.renderOrder = 10 - Math.abs(Math.round(slot));
                });
                // 四根长线：从最下面一格的角延伸到最上面一格之外
                const lo = all[0], hi = all[all.length - 1];
                for (let c = 0; c < 4; c += 1) {
                    const d = hi[c].clone().sub(lo[c]);
                    put(lo[c].clone().addScaledVector(d, -0.6)); put(hi[c].clone().addScaledVector(d, 0.6));
                }
                // 每格外面再框一圈
                all.forEach((cs) => { for (let c = 0; c < 4; c += 1) { put(cs[c]); put(cs[(c + 1) % 4]); } });
                wireGeo.attributes.position.needsUpdate = true;
                wireGeo.setDrawRange(0, w / 3);
                eng.render3d(scene, camera, out);
                camera.clearViewOffset();
                const [la] = eng.layers;
                const a = la.clear();
                const total = Math.max(1, (f.lines?.length) || 8);
                const line = shot[cur];
                hud.label(a, 'MEMORY REEL', W * 0.035, H * 0.25, { size: 10, colour: rgba('bone', 0.5) });
                a.font = font('mono', 30, 700); a.fillStyle = rgba('bone', 0.95);
                a.fillText(`L.${String(((line || list[1])?.index ?? 0) + 1).padStart(3, '0')} / ${String(total).padStart(3, '0')}`, W * 0.035, H * 0.25 + 36);
                hud.label(a, 'SNOW RESCUE  ·  ARCHIVE', W * 0.035, H * 0.25 + 54, { size: 9, colour: rgba('pink', 0.8) });
                P.util.plateFrame(a, f, W, H, { tag: 'CHRONOLOGICAL MEMORY FILM', accent: 'cyan' });
                eng.comp(la.upload(), out);
                return { bloom: 0.45, halation: 0.04, ca: 0.2 + f.audio.impact, vignette: 0.6, threshold: 1.0 };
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
                const x0 = W * 0.1, x1 = W * 0.9, cy = H * 0.5, amp = H * 0.2;
                const open = prog(lt, 0, 0.8, ease.outCubic);
                const dur = Math.max(2, f.entry.end - f.entry.start);
                // 段尾 1.6 秒：波形收成一条白亮的横线（原版间奏结尾那样），切到下一镜
                const collapse = prog(lt, dur - 1.6, dur - 0.5, ease.inOutSine);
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
                    // 没有频谱（静音或拿不到数据）时用一条缓慢呼吸的长正弦，别成一条死线
                    if (!spec.length || f.audio.power < 0.02) y += Math.sin(u * 7 * Math.PI - t * 1.4) * 0.32 * (0.8 + 0.2 * Math.sin(t * 0.7));
                    y *= 1 - collapse;
                    pts.push([x0 + (x1 - x0) * u * open, cy - y * amp * env]);
                }
                b.lineWidth = 2.5 + collapse * 6; b.strokeStyle = collapse > 0.5 ? `rgba(255,240,250,${0.6 + collapse * 0.4})` : rgba('cyan', 0.95);
                b.beginPath(); pts.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y))); b.stroke();
                // 粉色李萨如环：几圈交叉的椭圆，跟着节奏慢慢转
                const lw = (x1 - x0) * 0.11 * (1 - collapse), lh = amp * 0.55 * (1 - collapse);
                b.strokeStyle = rgba('pink', 0.85); b.lineWidth = 1.8;
                b.beginPath();
                for (let i = 0; i <= 420; i += 1) {
                    const u = i / 420 * Math.PI * 2;
                    const px = W / 2 + Math.sin(3 * u + t * 0.4) * lw;
                    const py = cy + Math.sin(2 * u + t * 0.27 + f.audio.impact * 0.6) * lh;
                    if (i) b.lineTo(px, py); else b.moveTo(px, py);
                }
                b.stroke();
                // 框内细网格 + 框顶的一排小字
                a.strokeStyle = rgba('cyan', 0.08); a.lineWidth = 1;
                for (let gx = 1; gx < 8; gx += 1) { const xx = x0 + (x1 - x0) * gx / 8; a.beginPath(); a.moveTo(xx, cy - amp * 1.6); a.lineTo(xx, cy + amp * 1.6); a.stroke(); }
                for (let gy = 1; gy < 4; gy += 1) { const yy = cy - amp * 1.6 + amp * 3.2 * gy / 4; a.beginPath(); a.moveTo(x0, yy); a.lineTo(x1, yy); a.stroke(); }
                hud.label(a, `CH1: NOVA (PINK)  ·  CH2: VOICE (CYAN)  ·  10ms/DIV  ·  ${(40 + f.audio.power * 20).toFixed(0)}mV`, x0, cy - amp * 1.6 - 14, { size: 10, colour: rgba('cyan', 0.75) });
                hud.label(a, `${f.entry.kind === 'interlude' ? 'INTERLUDE' : String(f.entry.kind).toUpperCase()}  ·  ${hud.timecode(t)}  ·  F 9.9Hz`, x1, cy - amp * 1.6 - 14, { size: 10, align: 'right', colour: rgba('bone', 0.5) });
                // 框内底部一行衬线斜体引文
                let line = f.line;
                // 间奏里没有正在唱的句子：引上一句唱过的词，像回声
                let echo = false;
                if (!line) { for (const l of (f.lines || [])) if (l.startTime < t) line = l; echo = !!line; }
                const nextL = (f.lines || []).find(l => l.startTime > t);
                if (nextL && !f.line) hud.label(a, `NEXT SIGNAL IN ${(nextL.startTime - t).toFixed(1)}s`, x1, cy + amp * 1.6 + 30, { size: 10, align: 'right', colour: rgba('pink', 0.8) });
                a.textAlign = 'center';
                const q = line ? `“${line.fullText}”` : `“${f.track.title || ''}”`;
                const size = fit(a, q, 'serif', 400, (x1 - x0) * 0.8, 24, 14, 'italic');
                a.font = font('serif', size, 400, 'italic');
                a.fillStyle = rgba('bone', (echo ? 0.6 : 0.75) * (line && !echo ? prog(t, line.startTime - 0.3, line.startTime + 0.3) : 1) * (1 - collapse));
                a.fillText(q, W / 2, cy + amp * 1.6 - 22);
                P.util.plateFrame(a, f, W, H, { tag: 'HARMONIC OSCILLOSCOPE', accent: 'pink' });
                a.textAlign = 'left';
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.8 });
                return { bloom: 0.55, ca: 0.15, vignette: 0.5, threshold: 1.0, halation: 0 };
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

    // 左上「小字一行 + 巨字」：关键词之前的词做小字，关键词起做巨字（中文取最后几个字）
    const labelAndWord = (line) => {
        const upper = isLatin(line.fullText);
        const words = wordsOf(line);
        let key = keyWord(line);
        if (key < 0) key = 0;
        if (!upper) key = Math.max(key, words.length - 4);
        return { upper, pre: words.slice(0, key).map(w => w.text).join('').trim(), big: words.slice(key) };
    };

    P.register('lake', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
uniform float uT; uniform float uHorizon; uniform vec2 uStar;
void main() {
    vec2 px = fragPx();
    float hy = uHorizon;
    vec3 col = mix(vec3(0.012, 0.016, 0.04), vec3(0.003, 0.004, 0.012), smoothstep(hy, 0.0, px.y));
    if (px.y > hy) {
        float d = (px.y - hy) / (uRes.y / uScale - hy);
        col = mix(vec3(0.01, 0.016, 0.036), vec3(0.004, 0.006, 0.016), d);
        float w = sin(px.y * 0.7 - uT * 1.2 + sin(px.x * 0.008 + uT * 0.2) * 3.0);
        col += vec3(0.03, 0.05, 0.1) * smoothstep(0.94, 1.0, w) * (1.0 - d * 0.6);
        // 星星在水里的倒影
        float rx = abs(px.x - uStar.x);
        col += vec3(0.4, 0.6, 1.0) * exp(-rx * rx / 30.0) * exp(-(px.y - hy) / 160.0) * 0.12 * (0.6 + 0.4 * sin(px.y * 0.5 - uT * 3.0));
    }
    // 远处一线地平线和远山
    float hill = hy - 18.0 - 14.0 * sin(px.x * 0.004 + 1.3) - 8.0 * sin(px.x * 0.011);
    col = mix(col, vec3(0.006, 0.008, 0.02), step(hill, px.y) * step(px.y, hy));
    col += vec3(0.2, 0.32, 0.55) * exp(-pow((px.y - hy) / 1.2, 2.0)) * 0.25;
    vec2 sc = floor(px / 3.0);
    col += vec3(0.7) * step(0.9975, hash12(sc)) * step(px.y, hill) * 0.5;
    // 一颗亮星
    float r = length(px - uStar);
    col += vec3(0.7, 0.85, 1.0) * (exp(-r * r / 18.0) * 2.0 + exp(-r / 40.0) * 0.08);
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 }, uHorizon: { value: 500 }, uStar: { value: new eng.T.Vector2() } });
        const branches = (c, x, y, ang, len, depth, R) => {
            const x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
            c.lineWidth = Math.max(0.8, depth * 1.5);
            c.beginPath(); c.moveTo(x, y); c.lineTo(x1, y1); c.stroke();
            if (depth <= 0) return;
            branches(c, x1, y1, ang - 0.35 - R() * 0.3, len * (0.62 + R() * 0.15), depth - 1, R);
            branches(c, x1, y1, ang + 0.3 + R() * 0.3, len * (0.55 + R() * 0.15), depth - 1, R);
        };
        let ripples = [];
        let lastBeat = -1;
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                // 变体 1 且有「飞起」插画：SOAR 版（人物腾空、腰间一圈光环、粉色空心字）
                const soar = f.entry.variant === 1 && ctx.art?.flyFull?.ready;
                const hy = H * 0.5;
                const star = [W * 0.84, H * 0.22];
                bg.set({ uT: t, uHorizon: hy, uStar: star }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                const line = f.line;
                const k = line ? P.util.lineIn(f, line) : prog(lt, 0, 1);
                // 两侧枝丫剪影（很暗，几乎融进夜色）
                a.save(); a.strokeStyle = 'rgba(12,16,30,0.9)'; a.lineCap = 'round';
                branches(a, -20, H * 0.05, 0.25, W * 0.12, 6, P.util.rng(77));
                branches(a, W + 20, H * 0.02, Math.PI - 0.3, W * 0.11, 6, P.util.rng(91));
                a.restore();
                const cx = W * 0.5, fy = H * 0.84;
                // 水面上的同心圆：几圈静的 + 每拍荡开一圈
                for (let i = 1; i <= 6; i += 1) {
                    const r = W * 0.05 * i * i * 0.55 + W * 0.03;
                    b.strokeStyle = rgba('cyan', 0.16 - i * 0.018); b.lineWidth = 1;
                    b.beginPath(); b.ellipse(cx, fy, r, r * 0.16, 0, 0, Math.PI * 2); b.stroke();
                }
                const beat = Math.floor(t / 1.6);
                if (beat !== lastBeat) { ripples.push(t); lastBeat = beat; }
                ripples = ripples.filter(r0 => t - r0 < 5 && t >= r0);
                ripples.forEach((r0) => {
                    const u = (t - r0) / 5;
                    const r = 30 + u * W * 0.45;
                    b.strokeStyle = rgba('cyan', 0.5 * (1 - u)); b.lineWidth = 1.5;
                    b.beginPath(); b.ellipse(cx, fy, r, r * 0.16, 0, 0, Math.PI * 2); b.stroke();
                });
                // 人物
                const fig = soar ? P.util.figure(ctx, eng, 'flyFull', 'full', P.util.FULL) : P.util.figure(ctx, eng, 'standFull', 'full', P.util.FULL);
                const art = fig.art;
                if (art) {
                    const fh = H * (soar ? 0.56 : 0.46), fw = fh * art.w / art.h;
                    const lift = soar ? H * 0.06 + Math.sin(t * 0.9) * 8 + (1 - prog(lt, 0, 2.5, ease.outCubic)) * H * 0.1 : 0;
                    const fx = cx - fw / 2, top = fy - fh - lift;
                    if (soar) {
                        // 腰间光环：后半在人物后面，前半在前面
                        const ry = top + fh * 0.5, rr = fw * 0.95;
                        b.strokeStyle = rgba('cyan', 0.85); b.lineWidth = 2;
                        b.beginPath(); b.ellipse(cx, ry, rr, rr * 0.2, 0, Math.PI, Math.PI * 2); b.stroke();
                    }
                    // 倒影
                    a.save(); a.globalAlpha = soar ? 0.12 : 0.22;
                    const slices = 40, rh = fh * 0.6;
                    for (let i = 0; i < slices; i += 1) {
                        const sy = art.canvas.height * (1 - (i + 1) / slices), sh = art.canvas.height / slices;
                        const off = Math.sin(t * 2 + i * 0.6) * (1 + i * 0.12);
                        a.save(); a.translate(fx + off, fy + lift * 0.5 + rh * i / slices); a.scale(1, -1);
                        a.drawImage(art.canvas, 0, sy, art.canvas.width, sh, 0, -rh / slices, fw, rh / slices);
                        a.restore();
                    }
                    a.restore();
                    P.util.drawCel(a, b, art, fx, top, fw, fh, { glow: 0.6, tint: soar ? '#ff9cc8' : '#9fe8ff', alpha: prog(lt, 0, 0.8) });
                    if (soar) {
                        const ry = top + fh * 0.5, rr = fw * 0.95;
                        b.strokeStyle = rgba('cyan', 0.95); b.lineWidth = 2.5;
                        b.beginPath(); b.ellipse(cx, ry, rr, rr * 0.2, 0, 0, Math.PI); b.stroke();
                    }
                }
                // 左上：小字 + 空心巨字（唱到的字填上颜色）
                if (line) {
                    const { upper, pre, big } = labelAndWord(line);
                    const x = W * 0.035, y0 = H * 0.17;
                    a.save(); a.globalAlpha = k;
                    a.font = font('mono', 12, 700); a.fillStyle = rgba(soar ? 'pink' : 'bone', 0.8);
                    if (pre) a.fillText(fitStr(a, display(pre, true), W * 0.5), x + 3, y0);
                    const text = big.map(w => display(w.text, upper)).join('');
                    const size = fit(a, text, 'display', 900, W * 0.5, H * 0.13, 30);
                    const col = soar ? 'pink' : '#7f9cc8';
                    P.util.typeWords(a, big, t, x, y0 + size * 0.95, { size, fill: rgba(col, soar ? 0.9 : 0.55), outline: rgba(col, 0.6), upper, pop: false });
                    a.restore();
                }
                hud.label(a, `SURFACE DEPTH  ${(12 + f.audio.power * 3).toFixed(1)} M  //  MIRROR LAKE`, W * 0.965, H * 0.86, { size: 9, align: 'right', colour: rgba('bone', 0.35) });
                P.util.plateFrame(a, f, W, H, { tag: soar ? 'ASCENSION' : 'STILL WATER', accent: soar ? 'pink' : 'cyan' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.4 });
                return { bloom: 0.55, halation: 0.03, vignette: 0.7, threshold: 1.0 };
            }
        };
    });

    /* ───────────── 星海 cloudsea（灰色云海 + 中间一颗爆亮的星，左下小字 + 巨字） ───────────── */

    P.register('cloudsea', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
uniform float uT; uniform float uHorizon; uniform vec2 uStar; uniform float uFlare; uniform float uDark;
void main() {
    vec2 px = fragPx();
    float Hh = uRes.y / uScale, Ww = uRes.x / uScale;
    float hy = uHorizon;
    // 天空：上灰下更亮，接近原版那种雾灰
    vec3 col = mix(vec3(0.16, 0.16, 0.17), vec3(0.06, 0.06, 0.065), smoothstep(hy, 0.0, px.y));
    if (px.y > hy) {
        // 透视云海：越近越大，起伏的云头受光、背面发暗
        float z = 120.0 / max(px.y - hy, 0.5);
        vec2 q = vec2((px.x - Ww * 0.5) * z / 320.0, z + uT * 0.05) * 2.2;
        float n = fbm(q);
        float m = fbm(q * 2.3 + vec2(n * 1.2, 0.0));
        float n2 = fbm(q + vec2(0.0, 0.05));
        float ridge = smoothstep(0.3, 0.8, n * 0.65 + m * 0.45);
        // 朝光的一面亮：用沿视线方向的差分当坡度
        float slope = clamp((n - n2) * 14.0, -1.0, 1.0);
        ridge = clamp(ridge * (0.75 + 0.5 * slope), 0.0, 1.0);
        float dist = clamp((px.y - hy) / (Hh - hy), 0.0, 1.0);
        vec3 lo = vec3(0.03, 0.03, 0.035), hi = vec3(0.32, 0.32, 0.34);
        col = mix(lo, hi, ridge * (0.45 + 0.55 * (1.0 - dist)));
        col = mix(col, vec3(0.13, 0.13, 0.14), exp(-(px.y - hy) / 40.0) * 0.8);
        col *= 1.0 - uDark * dist * 0.6;
    }
    // 星：核 + 光晕 + 水平拉丝
    vec2 d = px - uStar;
    float r = length(d);
    vec3 starCol = vec3(1.0, 0.86, 0.95);
    col += starCol * (exp(-r * r / (40.0 * uFlare)) * 6.0 + exp(-r / (60.0 * uFlare)) * 0.5 + exp(-r / 260.0) * 0.12);
    col += starCol * exp(-abs(d.y) / 2.0) * exp(-abs(d.x) / (260.0 * uFlare)) * 1.2;
    col += starCol * exp(-abs(d.x) / 2.5) * exp(-abs(d.y) / (90.0 * uFlare)) * 0.6;
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 }, uHorizon: { value: 300 }, uStar: { value: new eng.T.Vector2() }, uFlare: { value: 1 }, uDark: { value: 0 } });
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const v = f.entry.variant;
                const star = [W * 0.5, H * (v === 1 ? 0.5 : 0.56)];
                const flare = 0.8 + f.audio.impact * 0.8 + Math.sin(t * 1.7) * 0.08 + prog(lt, 0, 0.6) * 0.2;
                bg.set({ uT: t, uHorizon: H * (v === 1 ? 0.28 : 0.2), uStar: star, uFlare: flare, uDark: v === 1 ? 0.6 : 0 }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                // 变体 1：星的上方一个很小的飞起的 Nova
                if (v === 1 && ctx.art?.flyFull?.ready) {
                    const art = P.util.figure(ctx, eng, 'flyFull', 'full', P.util.FULL).art;
                    if (art) {
                        const h = H * 0.12, w = h * art.w / art.h;
                        const rise = prog(lt, 0, Math.max(3, f.entry.end - f.entry.start), ease.inOutSine);
                        P.util.drawCel(a, b, art, star[0] + W * 0.02 - w / 2, star[1] - H * 0.3 - rise * H * 0.08, w, h, { glow: 0.8, tint: '#ffd2e4' });
                    }
                }
                const line = f.line;
                if (line) {
                    const k = P.util.lineIn(f, line);
                    const { upper, pre, big } = labelAndWord(line);
                    const x = W * 0.035, y0 = H * 0.74;
                    a.save(); a.globalAlpha = k;
                    a.font = font('mono', 12, 700); a.fillStyle = rgba('cyan', 0.85);
                    if (pre) a.fillText(fitStr(a, display(pre, true), W * 0.5), x + 3, y0);
                    const text = big.map(w => display(w.text, upper)).join('');
                    const size = fit(a, text, 'display', 900, W * 0.62, H * 0.12, 30);
                    P.util.typeWords(a, big, t, x, y0 + size * 0.95, { size, fill: rgba('bone', 1), outline: rgba('bone', 0.45), upper });
                    a.restore();
                }
                P.util.plateFrame(a, f, W, H, { tag: 'STARRY OCEAN', accent: 'pink' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.3 });
                return { bloom: 0.8, halation: 0.05, vignette: 0.5, threshold: 0.9, grain: 0.6 };
            }
        };
    });

    /* ───────────── 雪落鼻尖 snowtouch（侧脸仰头，一片雪花停在鼻尖；左上两行小字，关键词粉色） ───────────── */

    P.register('snowtouch', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
uniform float uT;
float flake(vec2 px, float size, float speed, float seed) {
    vec2 q = px / size;
    q.y -= uT * speed;
    q.x += sin(q.y * 0.6 + seed) * 0.3;
    vec2 cell = floor(q);
    vec2 f = fract(q) - 0.5;
    float h = hash12(cell + seed);
    vec2 o = vec2(hash12(cell + seed + 3.1), hash12(cell + seed + 9.7)) - 0.5;
    return step(0.8, h) * smoothstep(0.06, 0.0, length(f - o * 0.6));
}
void main() {
    vec2 px = fragPx();
    vec3 col = mix(vec3(0.012, 0.012, 0.03), vec3(0.003, 0.003, 0.01), vUv.y);
    float s = flake(px, 120.0, 0.25, 1.0) * 0.4 + flake(px, 70.0, 0.4, 5.0) * 0.6;
    col += vec3(0.85, 0.9, 1.0) * s * 0.5;
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 } });
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                bg.set({ uT: t }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                const has = ctx.art?.touchSnow?.ready;
                const fig = has ? P.util.figure(ctx, eng, 'touchSnow', 'bust', P.util.BUST) : P.util.figure(ctx, eng, 'bustSide', 'bust', P.util.BUST);
                const art = fig.art;
                if (art) {
                    const push = prog(lt, 0, Math.max(4, f.entry.end - f.entry.start), ease.inOutSine);
                    const h = H * (1.02 + 0.05 * push), w = h * art.w / art.h;
                    const x = W * 0.97 - w + (1 - prog(lt, 0, 1, ease.outCubic)) * 40, y = H - h + H * 0.03;
                    P.util.drawCel(a, b, art, x, y, w, h, { glow: 0.55, tint: '#bfe8ff', alpha: prog(lt, 0, 0.8) });
                    if (has) {
                        // 鼻尖那片雪：一点青白闪光（插画里雪花大约在 0.79, 0.43）
                        const box = fig.rec.box || [0, 0, 1, 1];
                        const u = (0.79 - box[0]) / (box[2] - box[0]), v = (0.43 - box[1]) / (box[3] - box[1]);
                        const sx = x + w * u, sy = y + h * v;
                        const tw = 0.6 + 0.4 * Math.sin(t * 3.1) + f.audio.impact * 0.6;
                        const g = b.createRadialGradient(sx, sy, 0, sx, sy, 40 * tw);
                        g.addColorStop(0, rgba('bone', 0.9)); g.addColorStop(0.25, rgba('cyan', 0.45)); g.addColorStop(1, rgba('cyan', 0));
                        b.fillStyle = g; b.beginPath(); b.arc(sx, sy, 40 * tw, 0, Math.PI * 2); b.fill();
                    }
                }
                // 远处几颗粉色星
                const R = P.util.rng(f.entry.index * 3 + 11);
                for (let i = 0; i < 7; i += 1) {
                    const sx = W * R() * 0.55, sy = H * (0.1 + R() * 0.8), r = 1.2 + R() * 2;
                    b.fillStyle = rgba(i % 3 ? 'bone' : 'pink', 0.5 + 0.5 * Math.sin(t * (1 + R()) + i));
                    b.beginPath(); b.arc(sx, sy, r, 0, Math.PI * 2); b.fill();
                }
                const line = f.line;
                if (line) {
                    const k = P.util.lineIn(f, line);
                    const upper = isLatin(line.fullText);
                    const words = wordsOf(line);
                    const key = keyWord(line);
                    a.save(); a.globalAlpha = k;
                    const size = Math.round(H * 0.034);
                    const rows = P.util.splitRows(a, line, size, 'sans', upper);
                    rows.forEach((r, i) => {
                        r.forEach((w) => { w.__key = words.indexOf(w) === key; });
                        let px = W * 0.07;
                        r.forEach((w) => {
                            a.font = font('sans', size, 700);
                            const s = display(w.text, false);
                            const on = P.util.sung(w, t);
                            a.fillStyle = rgba(w.__key ? 'pink' : 'bone', 0.25 + 0.75 * on);
                            a.fillText(s, px, H * 0.25 + i * size * 1.5);
                            px += a.measureText(s).width;
                        });
                    });
                    a.restore();
                }
                P.util.plateFrame(a, f, W, H, { tag: 'FIRST SNOW  //  NOSE CONTACT', accent: 'pink' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.3 });
                return { bloom: 0.5, halation: 0.03, vignette: 0.6, threshold: 1.0 };
            }
        };
    });

    /* ───────────── 冬夜城 city（整幅学院城夜景，Nova 站在左下，右上衬线斜体两行） ───────────── */

    P.register('city', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
void main() { gl_FragColor = vec4(0.01, 0.014, 0.04, 1.0); }`, {});
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                bg.set({}).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                const city = ctx.art?.city;
                if (city?.ready) {
                    // 慢慢横移 + 推近
                    const img = city.img;
                    const k = prog(lt, 0, Math.max(4, f.entry.end - f.entry.start), ease.inOutSine);
                    const sc = Math.max(W / img.width, H / img.height) * (1.08 + 0.05 * k);
                    const w = img.width * sc, h = img.height * sc;
                    a.drawImage(img, (W - w) * (0.15 + 0.7 * k), H - h, w, h);
                    // 压暗一层夜色，让窗灯更突出
                    a.fillStyle = 'rgba(4,8,30,0.32)'; a.fillRect(0, 0, W, H);
                    // 远处窗灯闪一闪
                    const R = P.util.rng(f.entry.index * 5 + 1);
                    for (let i = 0; i < 14; i += 1) {
                        const x = W * R(), y = H * (0.55 + R() * 0.35);
                        const tw = Math.max(0, Math.sin(t * (0.8 + R() * 1.5) + R() * 9));
                        const g = b.createRadialGradient(x, y, 0, x, y, 14);
                        g.addColorStop(0, rgba('gold', 0.5 * tw)); g.addColorStop(1, rgba('gold', 0));
                        b.fillStyle = g; b.fillRect(x - 14, y - 14, 28, 28);
                    }
                }
                // 天上一颗十字星
                const sx = W * 0.82, sy = H * 0.3, st = 0.6 + 0.4 * Math.sin(t * 1.3) + f.audio.impact;
                b.strokeStyle = rgba('bone', 0.9); b.lineWidth = 1.5;
                b.beginPath(); b.moveTo(sx - 16 * st, sy); b.lineTo(sx + 16 * st, sy); b.moveTo(sx, sy - 16 * st); b.lineTo(sx, sy + 16 * st); b.stroke();
                const g2 = b.createRadialGradient(sx, sy, 0, sx, sy, 18); g2.addColorStop(0, rgba('bone', 1)); g2.addColorStop(1, rgba('pink', 0));
                b.fillStyle = g2; b.beginPath(); b.arc(sx, sy, 18, 0, Math.PI * 2); b.fill();
                // Nova 站在左下（平涂全身，带青色轮廓光）
                const fig = P.util.figure(ctx, eng, 'standFull', 'full', P.util.FULL).art;
                if (fig) {
                    const h = H * 0.5, w = h * fig.w / fig.h;
                    P.util.drawCel(a, b, fig, W * 0.16, H - h * 0.92, w, h, { glow: 0.6, tint: '#7ef0ff', alpha: prog(lt, 0, 1) });
                }
                const line = f.line;
                if (line) {
                    const k = P.util.lineIn(f, line);
                    a.save(); a.globalAlpha = k; a.textAlign = 'right';
                    const size = fit(a, line.fullText, 'serif', 400, W * 0.4, H * 0.04, 18, 'italic');
                    a.font = font('serif', size, 400, 'italic'); a.fillStyle = rgba('bone', 0.95);
                    a.fillText(line.fullText, W * 0.95, H * 0.24);
                    const tr = translationOf(line);
                    if (tr) { a.font = font('serif', size * 0.6, 400, 'italic'); a.fillStyle = rgba('pink', 0.85); a.fillText(fitStr(a, tr, W * 0.4), W * 0.95, H * 0.24 + size * 1.1); }
                    a.restore();
                }
                hud.label(a, 'LANDS-END NIGHT SKYLINE  //  CHOSEN WORLD', W * 0.95, H * 0.16, { size: 9, align: 'right', colour: rgba('bone', 0.45) });
                P.util.plateFrame(a, f, W, H, { tag: 'ACADEMY CITY AT NIGHT', accent: 'gold' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.4 });
                return { bloom: 0.45, halation: 0.03, vignette: 0.55, threshold: 0.95 };
            }
        };
    });

    /* ───────────── 星图页 atlas（米色天体星图纸，中间两排大字实心/空心，DEST: FOUND 章） ───────────── */

    P.register('atlas', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
void main() {
    vec2 px = fragPx();
    vec2 c = uRes / uScale * vec2(0.5, 0.55);
    float fib = fbm(px * 0.03) * 0.6 + fbm(px * 0.2) * 0.4;
    vec3 col = vec3(0.86, 0.83, 0.77) * (0.95 + 0.06 * fib);
    float r = length(px - c);
    float rings = abs(mod(r, 110.0) - 55.0);
    col -= vec3(0.05, 0.05, 0.04) * pxLine(55.0 - rings, 1.0);
    float ang = atan(px.y - c.y, px.x - c.x);
    float spokes = abs(mod(ang * 12.0 / 3.14159, 1.0) - 0.5) * r * 0.26;
    col -= vec3(0.04, 0.04, 0.03) * pxLine(spokes, 1.0) * step(80.0, r);
    vec2 d = vUv - 0.5;
    col *= 1.0 - dot(d, d) * 0.3;
    gl_FragColor = vec4(col, 1.0);
}`, {});
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                bg.set({}).render(out);
                const [la] = eng.layers;
                const a = la.clear();
                const INK = '#26232c';
                // 顶部黑条表头
                a.fillStyle = 'rgba(30,28,36,0.92)'; a.fillRect(W * 0.035, H * 0.08, W * 0.93, 22);
                a.font = font('mono', 10, 700); a.fillStyle = '#efe8da';
                a.fillText(`CELESTIAL ATLAS  //  PLATE ${String(f.entry.index + 1).padStart(3, '0')}  //  NOVA (PINK) & VOYAGER (CYAN) CONVERGENCE`, W * 0.045, H * 0.08 + 15);
                a.textAlign = 'right'; a.fillText('EPOCH: SNOWFALL REUNION  ·  SCALE 1 : 10^9', W * 0.955, H * 0.08 + 15); a.textAlign = 'left';
                const line = f.line;
                if (line) {
                    const k = P.util.lineIn(f, line);
                    const upper = isLatin(line.fullText);
                    const { pre, big } = labelAndWord(line);
                    a.save(); a.globalAlpha = k;
                    a.font = font('mono', 12, 700); a.fillStyle = 'rgba(38,35,44,0.7)'; a.textAlign = 'center';
                    if (pre) a.fillText(fitStr(a, display(pre, true), W * 0.5), W / 2, H * 0.34);
                    a.textAlign = 'left';
                    // 按宽度对半分两排
                    a.font = font('display', 100, 900);
                    const ws = big.map(w => a.measureText(display(w.text, upper)).width);
                    const tot = ws.reduce((m, v) => m + v, 0);
                    let acc = 0, cut = big.length;
                    for (let i = 1; i < big.length; i += 1) { acc += ws[i - 1]; if (acc >= tot / 2) { cut = i; break; } }
                    const rows = [big.slice(0, cut), big.slice(cut)];
                    const rowsN = rows.filter(r => r.length);
                    const size = P.util.rowsFit(a, rowsN, W * 0.7, H * 0.12, 'display', upper);
                    const cols = [INK, '#e0457a'];
                    rowsN.forEach((r, i) => {
                        a.font = font('display', size, 900);
                        const wsum = r.reduce((m, w) => m + a.measureText(display(w.text, upper)).width, 0);
                        P.util.typeWords(a, r, t, W / 2 - wsum / 2, H * 0.36 + size * (0.95 + i * 1.02), { size, fill: cols[i], outline: i ? 'rgba(224,69,122,0.6)' : 'rgba(38,35,44,0.45)', upper });
                    });
                    const tr = translationOf(line);
                    if (tr) { a.font = font('serif', 18, 400); a.fillStyle = 'rgba(38,35,44,0.75)'; a.textAlign = 'center'; a.fillText(fitStr(a, tr, W * 0.6), W / 2, H * 0.36 + size * (rowsN.length * 1.02 + 0.6)); a.textAlign = 'left'; }
                    a.restore();
                }
                // DEST: FOUND 章，后半段盖下来
                const rk = prog(lt, Math.max(1.5, (f.entry.end - f.entry.start) * 0.55), Math.max(1.7, (f.entry.end - f.entry.start) * 0.55) + 0.18, ease.outBack);
                if (rk > 0) {
                    a.save(); a.translate(W * 0.76, H * 0.76); a.rotate(-0.08); a.scale(1.5 - 0.5 * rk, 1.5 - 0.5 * rk); a.globalAlpha = Math.min(1, rk * 1.5) * 0.9;
                    a.strokeStyle = '#e0457a'; a.lineWidth = 3; a.strokeRect(-110, -36, 220, 64);
                    a.font = font('mono', 8, 700); a.fillStyle = '#e0457a'; a.textAlign = 'center'; a.fillText('COORDINATES LOCK  ·  VERIFIED', 0, -20);
                    a.font = font('display', 30, 900); a.fillText('DEST: FOUND', 0, 12);
                    a.font = font('mono', 7, 600); a.fillText('NOVA & VOYAGER  ·  ACK', 0, 24);
                    a.restore();
                }
                P.util.plateFrame(a, f, W, H, { tag: 'CELESTIAL ATLAS', accent: '#e0457a', dark: false });
                eng.comp(la.upload(), out);
                return { bloom: 0.08, threshold: 1.5, halation: 0, vignette: 0.3, grain: 0.45, ca: 0.03 };
            }
        };
    });


    /* ───────────── 星光公路 starroad（暗云海上两排巨字：白一排、粉一排，青色射线从下方炸开） ───────────── */

    P.register('starroad', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
uniform float uT; uniform vec2 uFlare; uniform float uFlareK;
void main() {
    vec2 px = fragPx();
    vec2 res = uRes / uScale;
    vec2 uv = px / res;
    vec3 col = vec3(0.006, 0.006, 0.01);
    // 星
    vec2 sc = floor(px / 3.0);
    float st = step(0.9988, hash12(sc));
    col += vec3(0.7, 0.8, 1.0) * st * (0.25 + 0.75 * hash12(sc + 3.0)) * (1.0 - uv.y * 0.6);
    // 暗云海：下半屏透视 fbm，只有云顶被远处的光擦亮一点
    float hz = 0.42;
    if (uv.y > hz) {
        float dz = (uv.y - hz);
        vec2 w = vec2((uv.x - 0.5) / (dz + 0.04), 1.0 / (dz + 0.04)) * 0.9;
        w.y += uT * 0.25;
        float n = fbm(w * 0.6 + vec2(0.0, uT * 0.05));
        float n2 = fbm(w * 1.7 + 4.0);
        float c = smoothstep(0.35, 0.8, n * 0.75 + n2 * 0.35);
        float rim = smoothstep(0.55, 0.62, n) * (1.0 - smoothstep(0.62, 0.78, n));
        float fade = smoothstep(hz, hz + 0.12, uv.y);
        vec3 cloud = vec3(0.03, 0.028, 0.036) * c + vec3(0.06, 0.05, 0.07) * rim;
        cloud += vec3(0.08, 0.05, 0.08) * rim * exp(-length(uv - uFlare) * 3.0) * uFlareK;
        col = mix(col, cloud, fade * 0.95);
    }
    // 远处的大光点（星）
    float d = length((uv - uFlare) * vec2(res.x / res.y, 1.0));
    col += vec3(1.0, 0.82, 0.92) * (0.012 / (d * d + 0.0004)) * 0.02 * uFlareK;
    col += vec3(0.9, 0.5, 0.75) * exp(-d * 9.0) * 0.18 * uFlareK;
    // 四角星芒
    vec2 q = (uv - uFlare) * vec2(res.x / res.y, 1.0);
    col += vec3(1.0, 0.85, 0.95) * (exp(-abs(q.y) * 500.0) * exp(-abs(q.x) * 7.0) + exp(-abs(q.x) * 500.0) * exp(-abs(q.y) * 9.0)) * 0.5 * uFlareK;
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 }, uFlare: { value: new eng.T.Vector2(0.62, 0.3) }, uFlareK: { value: 1 } });
        const R = P.util.rng(77);
        const RAYS = Array.from({ length: 22 }, () => ({ a: -Math.PI * (0.02 + R() * 0.96), len: 0.25 + R() * 0.6, w: 0.6 + R() * 1.4, d: R() * 0.3 }));
        const SHARDS = Array.from({ length: 10 }, () => ({ a: -Math.PI * R(), r: 0.2 + R() * 0.5, s: 4 + R() * 8, rot: R() * 6 }));
        const DOTS = Array.from({ length: 3 }, () => ({ x: 0.55 + R() * 0.4, y: 0.12 + R() * 0.3, r: 3 + R() * 4 }));
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const v = f.entry.variant;
                const impact = f.audio.impact;
                // 光点从右上慢慢移到中间；变体 1 停在左边
                const fx = v === 1 ? 0.3 + lt * 0.006 : 0.66 - lt * 0.01;
                bg.set({ uT: t, uFlare: new eng.T.Vector2(clamp(fx, 0.15, 0.85), 0.3 + Math.sin(t * 0.3) * 0.02), uFlareK: 0.8 + impact * 0.8 }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                // 远处几颗青白小光球
                DOTS.forEach((d) => {
                    const g = b.createRadialGradient(d.x * W, d.y * H, 0, d.x * W, d.y * H, d.r * 4);
                    g.addColorStop(0, 'rgba(230,245,255,0.95)'); g.addColorStop(0.25, 'rgba(126,200,255,0.5)'); g.addColorStop(1, 'rgba(126,200,255,0)');
                    b.fillStyle = g; b.beginPath(); b.arc(d.x * W, d.y * H, d.r * 4, 0, Math.PI * 2); b.fill();
                });
                const line = f.line;
                let burst = 0;
                if (line) {
                    const k = P.util.lineIn(f, line);
                    const lw = labelAndWord(line);
                    const upper = lw.upper;
                    // 中文整句拆两排（白一排、粉一排）；英文前半句做小标签
                    const big = upper ? lw.big : wordsOf(line);
                    const pl = (f.lines || []).find(l => l.index === line.index - 1);
                    const pre = upper ? lw.pre : (pl ? (pl.fullText || '') : '');
                    // 第二排开唱的那一刻炸开射线
                    a.font = font('display', 100, 900);
                    const ws = big.map(w => a.measureText(display(w.text, upper)).width);
                    const tot = ws.reduce((m, x) => m + x, 0);
                    let acc = 0, cut = big.length;
                    for (let i = 1; i < big.length; i += 1) { acc += ws[i - 1]; if (acc >= tot * 0.45) { cut = i; break; } }
                    const rows = [big.slice(0, cut), big.slice(cut)].filter(r => r.length);
                    const size = P.util.rowsFit(a, rows, W * 0.6, H * 0.16, 'display', upper);
                    const x0 = W * 0.06, y0 = H * 0.36;
                    a.save(); a.globalAlpha = k;
                    a.font = font('mono', 12, 700); a.fillStyle = rgba('bone', 0.85);
                    if (pre) a.fillText(fitStr(a, display(pre, true), W * 0.5), x0, y0);
                    rows.forEach((r, i) => {
                        P.util.typeWords(a, r, t, x0, y0 + size * (1.05 + i * 1.0), { size, fill: i ? rgba('pink', 1) : rgba('bone', 1), outline: i ? 'rgba(126,200,255,0.55)' : 'rgba(126,200,255,0.4)', upper });
                    });
                    a.restore();
                    const r2 = rows[rows.length - 1];
                    if (r2 && r2[0]) burst = prog(t, r2[0].start - 0.05, r2[0].start + 0.5, ease.outCubic) * (1 - prog(t, r2[0].start + 1.2, r2[0].start + 3.5));
                }
                // 青色射线：从下方中间往上炸开，跟着第二排出来
                if (burst > 0.01) {
                    const cx = W * 0.5, cy = H * 0.86;
                    b.lineCap = 'round';
                    RAYS.forEach((r) => {
                        const k = clamp((burst - r.d) / (1 - r.d));
                        if (k <= 0) return;
                        const L = r.len * H * (0.4 + 0.9 * k);
                        const s0 = L * 0.15 * k;
                        b.strokeStyle = `rgba(126,200,255,${0.75 * k})`; b.lineWidth = r.w;
                        b.beginPath(); b.moveTo(cx + Math.cos(r.a) * s0, cy + Math.sin(r.a) * s0 * 0.6); b.lineTo(cx + Math.cos(r.a) * L * 1.8, cy + Math.sin(r.a) * L * 0.6); b.stroke();
                    });
                    SHARDS.forEach((s) => {
                        const R2 = s.r * H * (0.3 + burst);
                        const x = cx + Math.cos(s.a) * R2 * 1.8, y = cy + Math.sin(s.a) * R2 * 0.7;
                        a.save(); a.translate(x, y); a.rotate(s.rot + t); a.globalAlpha = burst;
                        a.fillStyle = 'rgba(126,200,255,0.8)'; a.beginPath(); a.moveTo(0, -s.s); a.lineTo(s.s * 0.7, s.s * 0.6); a.lineTo(-s.s * 0.7, s.s * 0.6); a.closePath(); a.fill();
                        a.restore();
                    });
                }
                hud.label(a, 'INTERSTELLAR ROUTE  //  STARLIGHT SIGNAL LOCKED', W * 0.035, H * 0.09, { size: 9, colour: rgba('pink', 0.7) });
                hud.label(a, 'TARGET: LONELY ROADS  ·  CLOUD DECK 4.2 AU', W * 0.035, H * 0.09 + 14, { size: 9, colour: rgba('bone', 0.4) });
                P.util.plateFrame(a, f, W, H, { tag: 'STARLIGHT // CLOUD DECK', accent: 'pink' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.5 });
                return { bloom: 0.45, halation: 0.04, vignette: 0.6, threshold: 0.95, grain: 0.05, ca: 0.15 + impact * 0.4 };
            }
        };
    });


    /* ───────────── 冬日笔记 notebook（方格本：手写句子、贴着的雪花速写慢慢化成嫩芽，右上气温回升） ───────────── */

    P.register('notebook', (ctx) => {
        const { eng } = ctx;
        const bg = new eng.Pass(`
void main() {
    vec2 px = fragPx();
    vec2 res = uRes / uScale;
    float fib = fbm(px * 0.03) * 0.6 + fbm(px * 0.2) * 0.4;
    vec3 col = vec3(0.93, 0.91, 0.87) * (0.95 + 0.06 * fib);
    vec2 g = 16.0 - abs(mod(px, 32.0) - 16.0);
    col -= vec3(0.03, 0.025, 0.02) * pxLine(min(g.x, g.y), 0.7);
    // 左边红色页边线
    col = mix(col, vec3(0.86, 0.45, 0.52), pxLine(abs(px.x - res.x * 0.075), 0.8) * 0.5);
    vec2 d = vUv - 0.5;
    col *= 1.0 - dot(d, d) * 0.3;
    gl_FragColor = vec4(col, 1.0);
}`, {});
        const INK = 'rgba(34,32,42,0.92)', FAINT = 'rgba(40,40,52,0.45)', RED = '#d23a5e';
        const snowflake = (a, cx, cy, r, k) => {
            a.save(); a.translate(cx, cy); a.strokeStyle = `rgba(40,38,50,${0.85 * k})`; a.lineWidth = 1.4; a.lineCap = 'round';
            for (let i = 0; i < 6; i += 1) {
                a.save(); a.rotate(i * Math.PI / 3);
                a.beginPath(); a.moveTo(0, 0); a.lineTo(0, -r);
                for (const f of [0.35, 0.6, 0.82]) { const L = r * (0.32 - f * 0.18); a.moveTo(0, -r * f); a.lineTo(-L, -r * f - L); a.moveTo(0, -r * f); a.lineTo(L, -r * f - L); }
                a.stroke(); a.restore();
            }
            a.fillStyle = `rgba(224,69,122,${0.5 * k})`; a.beginPath(); a.arc(0, 0, r * 0.08, 0, Math.PI * 2); a.fill();
            a.restore();
        };
        const sprout = (a, x, y, h, k) => {
            if (k <= 0) return;
            a.save(); a.strokeStyle = 'rgba(60,70,60,0.85)'; a.lineWidth = 1.6; a.lineCap = 'round';
            const top = y - h * k;
            a.beginPath(); a.moveTo(x, y); a.quadraticCurveTo(x - 4, (y + top) / 2, x, top); a.stroke();
            a.fillStyle = 'rgba(224,69,122,0.75)';
            const lk = clamp((k - 0.4) / 0.6);
            a.beginPath(); a.ellipse(x - 10 * lk, top + 6, 11 * lk, 4 * lk, -0.5, 0, Math.PI * 2); a.fill();
            a.fillStyle = 'rgba(90,140,110,0.75)';
            a.beginPath(); a.ellipse(x + 10 * lk, top + 10, 10 * lk, 3.6 * lk, 0.5, 0, Math.PI * 2); a.fill();
            const g = a.createRadialGradient(x, y, 0, x, y, 30); g.addColorStop(0, 'rgba(126,200,255,0.25)'); g.addColorStop(1, 'rgba(126,200,255,0)');
            a.fillStyle = g; a.beginPath(); a.arc(x, y, 30, 0, Math.PI * 2); a.fill();
            a.restore();
        };
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const dur = Math.max(3, f.entry.end - f.entry.start);
                const p = clamp(lt / dur);
                bg.set({}).render(out);
                const [la] = eng.layers;
                const a = la.clear();
                // 打孔
                for (const y of [0.3, 0.55, 0.8]) { a.fillStyle = 'rgba(20,18,24,0.85)'; a.beginPath(); a.arc(W * 0.035, H * y, 7, 0, Math.PI * 2); a.fill(); }
                // 页眉
                a.font = font('mono', 9, 700); a.fillStyle = FAINT;
                a.fillText(`STUDENT: NOVA   ·   NOTEBOOK NO. ${String(21 + f.entry.index).padStart(3, '0')}   ·   WINTER → SPRING OBSERVATION`, W * 0.17, H * 0.2);
                // 右上气温：从零下慢慢回到零上
                const temp = -12.4 + p * 23.2;
                a.font = font('mono', 22, 700); a.textAlign = 'right';
                a.fillStyle = temp < 0 ? 'rgba(70,170,230,0.95)' : 'rgba(224,69,122,0.95)';
                a.fillText(`${temp >= 0 ? '+' : ''}${temp.toFixed(1)}°C`, W * 0.92, H * 0.21); a.textAlign = 'left';
                // 贴着的卡片：雪花速写，后半段化掉、旁边长出嫩芽
                const cx = W * 0.72, cy = H * 0.4, cw = W * 0.17, ch = H * 0.3;
                a.save(); a.translate(cx, cy); a.rotate(-0.02);
                a.shadowColor = 'rgba(0,0,0,0.12)'; a.shadowBlur = 10; a.shadowOffsetY = 3;
                a.fillStyle = '#fbfaf7'; a.fillRect(-cw / 2, -ch / 2, cw, ch); a.shadowColor = 'transparent';
                a.font = font('mono', 7, 700); a.fillStyle = FAINT; a.fillText('SPECIMEN 001  ·  SNOW CRYSTAL SKETCH (6x)', -cw / 2 + 8, -ch / 2 + 14);
                const melt = prog(p, 0.55, 0.9);
                snowflake(a, 0, 4, Math.min(cw, ch) * 0.3 * (1 - melt * 0.7), 1 - melt * 0.85);
                a.fillStyle = 'rgba(236,222,190,0.75)';
                a.save(); a.translate(-cw / 2 + 6, -ch / 2 - 2); a.rotate(-0.6); a.fillRect(-22, -7, 44, 14); a.restore();
                a.save(); a.translate(cw / 2 - 6, ch / 2 + 2); a.rotate(-0.6); a.fillRect(-22, -7, 44, 14); a.restore();
                a.restore();
                sprout(a, cx + cw * 0.38, cy + ch * 0.72, H * 0.09, prog(p, 0.7, 1, ease.outCubic));
                // 手写句子：这一镜已经唱过的句子一行行写下来
                const shot = f.shot || [];
                const x0 = W * 0.13;
                let y = H * 0.33;
                const cur = f.line;
                shot.forEach((l) => {
                    if (t < l.startTime - 0.1) return;
                    const words = wordsOf(l);
                    let key = keyWord(l); if (key < 0) key = words.length - 1;
                    const size = Math.round(H * 0.044);
                    let x = x0;
                    words.forEach((w, i) => {
                        const on = prog(t, w.start - 0.05, w.start + 0.25);
                        if (on <= 0) return;
                        const hot = i >= key && !isLatin(l.fullText) ? i >= words.length - 2 : i === key;
                        a.font = font('serif', size, 400, 'italic');
                        a.fillStyle = hot ? `rgba(224,69,122,${on})` : `rgba(34,32,42,${0.9 * on})`;
                        a.fillText(w.text, x, y);
                        x += a.measureText(w.text).width;
                    });
                    const tr = translationOf(l);
                    if (tr) { a.font = font('sans', 12, 400); a.fillStyle = l === cur ? 'rgba(40,40,52,0.6)' : 'rgba(40,40,52,0.35)'; a.fillText(fitStr(a, tr, W * 0.45), x0, y + size * 0.85); }
                    y += size * 2.1;
                });
                // 红勾 + 批注
                const ck = prog(p, 0.25, 0.4);
                if (ck > 0) {
                    const bx = W * 0.48, by = H * 0.33;
                    a.strokeStyle = RED; a.lineWidth = 3; a.lineCap = 'round'; a.beginPath();
                    a.moveTo(bx, by); a.lineTo(bx + 10 * Math.min(1, ck * 2), by + 12 * Math.min(1, ck * 2));
                    if (ck > 0.5) a.lineTo(bx + 10 + 26 * (ck - 0.5) * 2, by + 12 - 34 * (ck - 0.5) * 2);
                    a.stroke();
                    a.font = font('serif', 13, 400, 'italic'); a.fillStyle = `rgba(224,69,122,${ck})`; a.fillText('← Good work.  (Nova)', bx + 46, by - 4);
                }
                // 左下 Q 版贴纸
                const chibi = ctx.chibi?.(P.util.expressionOf(cur));
                if (chibi?.ready) {
                    const sx = W * 0.1, sy = H * 0.72, ss = H * 0.11;
                    a.save(); a.translate(sx + ss / 2, sy + ss / 2); a.rotate(-0.05);
                    a.fillStyle = '#fff'; a.shadowColor = 'rgba(0,0,0,0.15)'; a.shadowBlur = 6; roundRect(a, -ss / 2 - 6, -ss / 2 - 6, ss + 12, ss + 12, 10); a.fill(); a.shadowColor = 'transparent';
                    a.drawImage(chibi.img, -ss / 2, -ss / 2, ss, ss);
                    a.restore();
                }
                P.util.plateFrame(a, f, W, H, { tag: "NOVA'S WINTER NOTEBOOK  //  SNOWFLAKE MELT", accent: 'pink', dark: false });
                eng.comp(la.upload(), out);
                return { bloom: 0.08, halation: 0, vignette: 0.25, threshold: 1.2, grain: 0.05, ca: 0 };
            }
        };
    });

})(window);
