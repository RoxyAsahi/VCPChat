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
            // 普通 RGBA8、着色器里解 sRGB：唱的时候这格每帧重画重传，sRGB 格式会走「读回内存再上传」的慢路
            tex.colorSpace = T.NoColorSpace ?? '';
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
vec3 srgbDecode(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void main() { vec4 c = texture2D(tMap, vUv); c.rgb = srgbDecode(c.rgb); gl_FragColor = vec4(c.rgb * uGain, c.a) * uFade; }`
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
            const sungKey = active && line ? wordsOf(line).map(w => Math.round(sung(w, t) * 6)).join('') : (line && line.endTime < t ? -2 : -1); // 只在字的亮度档变了才重画、重传贴图
            const key = `${line?.index}|${key0}|${art ? 1 : 0}|${sungKey}|${slot}`;
            if (card.key === key) return;
            card.key = key;
            const g = card.g;
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.clearRect(0, 0, CW, CH);
            // 原版每格一种描边色（青/粉/黄轮换），底色是灰蓝石板，底部一条深色字带
            const ACC = [[126, 226, 240], [236, 120, 168], [236, 206, 96]];
            const ac = ACC[(line?.index ?? slot) % ACC.length];
            const acc = (a) => `rgba(${ac[0]},${ac[1]},${ac[2]},${a})`;
            const BAND = CH * 0.27;
            g.fillStyle = '#2c3346'; g.fillRect(6, 6, CW - 12, CH - 12);
            if (art) {
                const s = Math.max((CW - 12) / art.w, (CH - 12) / art.h * 0.95) * 0.82;
                const w = art.w * s, h = art.h * s;
                g.save(); g.beginPath(); g.rect(6, 6, CW - 12, CH - 12 - BAND); g.clip();
                const bgG = g.createLinearGradient(0, 0, 0, CH); bgG.addColorStop(0, '#333b52'); bgG.addColorStop(1, '#262c3d');
                g.fillStyle = bgG; g.fillRect(6, 6, CW - 12, CH - 12);
                // 星点 + 一条地平细线
                const R = P.util.rng((line?.index ?? 0) * 13 + 5);
                for (let i = 0; i < 26; i += 1) { g.fillStyle = `rgba(235,240,255,${0.35 + R() * 0.5})`; g.fillRect(R() * CW, R() * CH * 0.6, 3, 3); }
                g.strokeStyle = acc(0.55); g.lineWidth = 2; g.beginPath(); g.moveTo(CW * 0.1, CH * 0.62); g.lineTo(CW * 0.9, CH * 0.5); g.stroke();
                g.drawImage(art.canvas, CW * 0.66 - w / 2, 6 - h * 0.02, w, h);
                g.restore();
            }
            // 底部字带
            g.fillStyle = 'rgba(22,26,38,0.92)'; g.fillRect(6, CH - 6 - BAND, CW - 12, BAND);
            // 边框：外圈细的本色线 + 内细线
            g.lineWidth = 4; g.strokeStyle = acc(active ? 1 : 0.7); g.strokeRect(6, 6, CW - 12, CH - 12);
            g.lineWidth = 1.2; g.strokeStyle = acc(0.35); g.strokeRect(18, 18, CW - 36, CH - 36);
            // 编号条
            g.font = font('mono', 15, 700); g.fillStyle = 'rgba(239,232,220,0.85)';
            g.fillText(`L.${String((line?.index ?? 0) + 1).padStart(3, '0')}  //  ${String(expressionOf(line)).toUpperCase()} RESCUE`, 34, 44);
            if (line) {
                const upper = isLatin(line.fullText);
                const words = wordsOf(line);
                const text = words.map(w => display(w.text, upper)).join('');
                const size = Math.min(72, fit(g, text, 'display', 900, CW * 0.8, 72, 22));
                g.font = font('display', size, 900);
                const tw = g.measureText(text).width;
                let px = Math.max(36, (CW - tw) / 2);
                const y = CH - 6 - BAND / 2 + size * 0.36;
                // 原版字幕：唱到的字填本色，没唱到的是灰字
                words.forEach((w) => {
                    const sTxt = display(w.text, upper);
                    const ww = g.measureText(sTxt).width;
                    const on = active ? sung(w, t) : (line.endTime < t ? 1 : 0);
                    g.fillStyle = on > 0 ? acc(0.55 + on * 0.45) : 'rgba(120,128,148,0.85)';
                    g.fillText(sTxt, px, y);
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
    col += vec3(0.6) * step(0.9993, hash12(sc)) * 0.3;
    gl_FragColor = vec4(col, 1.0);
}`, {});
        // 塔的四根青色长线（穿过每格胶片的四个角）
        const wireGeo = new T.BufferGeometry();
        const wirePos = new Float32Array(4 * 2 * 3 + N * 8 * 3);
        wireGeo.setAttribute('position', new T.BufferAttribute(wirePos, 3));
        const wireMat = new T.LineBasicMaterial({ color: new T.Color('#8fd8e8'), transparent: true, opacity: 0.4, depthWrite: false });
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
uniform vec4 uBox;
void main() {
    vec2 px = fragPx();
    // 框外近黑；框里是一块微微发蓝的示波器屏，细网格只在屏里（原版那样一眼看得出「一台仪器」）
    vec2 lo = uBox.xy, hi = uBox.zw;
    float inside = step(lo.x, px.x) * step(px.x, hi.x) * step(lo.y, px.y) * step(px.y, hi.y);
    vec3 col = vec3(0.006, 0.007, 0.011);
    vec2 q = (px - lo) / (hi - lo);
    vec3 scr = mix(vec3(0.011, 0.016, 0.03), vec3(0.006, 0.009, 0.017), length(q - 0.5) * 1.2);
    vec2 g = 21.0 - abs(mod(px - lo, 42.0) - 21.0);
    scr += vec3(0.004, 0.007, 0.011) * pxLine(min(g.x, g.y), 1.0);
    col = mix(col, scr, inside);
    // 屏幕边缘一圈很淡的外发光
    vec2 dd = max(lo - px, px - hi);
    float out_ = length(max(dd, 0.0));
    col += vec3(0.004, 0.007, 0.012) * exp(-out_ * 0.12) * (1.0 - inside);
    gl_FragColor = vec4(col, 1.0);
}`, { uBox: { value: new eng.T.Vector4() } });
        const smooth = new Float32Array(96);
        let lastT = null;
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const x0 = W * 0.1, x1 = W * 0.9, cy = H * 0.5, amp = H * 0.2;
                bg.set({ uBox: [x0, cy - amp * 1.6, x1, cy + amp * 1.6] }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                const open = prog(lt, 0, 0.8, ease.outCubic);
                const dur = Math.max(2, f.entry.end - f.entry.start);
                // 段尾 1.6 秒：波形收成一条白亮的横线（原版间奏结尾那样），切到下一镜
                const collapse = prog(lt, dur - 1.6, dur - 0.5, ease.inOutSine);
                // 框
                a.strokeStyle = 'rgba(150,175,210,0.42)'; a.lineWidth = 1;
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
                    if (!spec.length || f.audio.power < 0.02) y += (Math.sin(u * 7 * Math.PI - t * 1.4) * 0.26 + Math.sin(u * 11.3 * Math.PI + t * 0.9 + 1.7) * 0.12 + Math.sin(u * 3.1 * Math.PI - t * 0.5) * 0.1) * (0.8 + 0.2 * Math.sin(t * 0.7));
                    y *= 1 - collapse;
                    pts.push([x0 + (x1 - x0) * u * open, cy - y * amp * env]);
                }
                b.lineWidth = 2.5 + collapse * 6; b.strokeStyle = collapse > 0.5 ? `rgba(255,240,250,${0.6 + collapse * 0.4})` : rgba('cyan', 0.95);
                b.beginPath(); pts.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y))); b.stroke();
                // 粉色李萨如环：三圈斜着交叉的椭圆，慢慢转，重拍时撑开一点（原版那种绕在波形上的环）
                const lw = (x1 - x0) * 0.12 * (1 - collapse) * (1 + f.audio.impact * 0.15), lh = amp * 0.32 * (1 - collapse);
                b.strokeStyle = rgba('pink', 0.85); b.lineWidth = 1.8;
                b.beginPath();
                for (let k = 0; k < 3; k += 1) {
                    const ang = (k - 1) * 0.42 + Math.sin(t * 0.3 + k * 2.1) * 0.25, ca = Math.cos(ang), sa = Math.sin(ang);
                    const sx = 1 - k * 0.12, oy = (k - 1) * lh * 0.18;
                    for (let i = 0; i <= 120; i += 1) {
                        const u = i / 120 * Math.PI * 2, ex = Math.cos(u) * lw * sx, ey = Math.sin(u) * lh;
                        const px = W / 2 + ex * ca - ey * sa, py = cy + oy + ex * sa + ey * ca;
                        if (i) b.lineTo(px, py); else b.moveTo(px, py);
                    }
                }
                b.stroke();
                // 框内细网格 + 框顶的一排小字
                a.strokeStyle = rgba('cyan', 0.08); a.lineWidth = 1;
                for (let gx = 1; gx < 8; gx += 1) { const xx = x0 + (x1 - x0) * gx / 8; a.beginPath(); a.moveTo(xx, cy - amp * 1.6); a.lineTo(xx, cy + amp * 1.6); a.stroke(); }
                for (let gy = 1; gy < 4; gy += 1) { const yy = cy - amp * 1.6 + amp * 3.2 * gy / 4; a.beginPath(); a.moveTo(x0, yy); a.lineTo(x1, yy); a.stroke(); }
                hud.label(a, `CH1: NOVA (PINK)  ·  CH2: VOICE (CYAN)  ·  10ms/DIV  ·  ${(40 + f.audio.power * 20).toFixed(0)}mV`, Math.max(x0, 212), cy - amp * 1.6 - 14, { size: 10, colour: rgba('cyan', 0.75) });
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
    // 原版这一镜是纯黑底，只有贴边一圈细红框：不铺网格
    vec3 col = vec3(0.006, 0.005, 0.009);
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
                        b.lineWidth = Math.max(0.8, 2.2 - sg.depth * 0.55);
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
                    void words;
                    const { pre, big } = labelAndWord(line);
                    const x = W * 0.035;
                    a.save();
                    a.globalAlpha = k;
                    a.font = font('mono', 13, 700);
                    a.fillStyle = rgba('cyan', 0.9);
                    if (pre) a.fillText(fitStr(a, display(pre, true), W * 0.5), x + 4, H * 0.38);
                    const bigText = big.map(w => display(w.text, upper)).join('');
                    const size = fit(a, bigText, 'display', 900, W * 0.5, H * 0.3, 40);
                    P.util.typeWords(a, big, t, x, H * 0.38 + size * 0.95, { size, fill: rgba('bone', 1), outline: rgba('bone', 0.4), upper });
                    a.restore();
                }
                // 贴边细红框（原版雪花镜四周那圈），顶边中间留一小段缺口放刻度字
                const fi = Math.round(Math.min(W, H) * 0.032);
                a.strokeStyle = 'rgba(224,58,98,0.85)'; a.lineWidth = 1.2;
                a.beginPath();
                a.moveTo(W / 2 - 60, fi); a.lineTo(fi, fi); a.lineTo(fi, H - fi); a.lineTo(W - fi, H - fi); a.lineTo(W - fi, fi); a.lineTo(W / 2 + 60, fi);
                a.stroke();
                hud.label(a, 'GROWTH  //  ' + hud.timecode(t), W / 2, fi + 3, { size: 9, align: 'center', colour: 'rgba(214,52,92,0.7)' });
                P.util.plateFrame(a, f, W, H, { tag: 'CRYSTAL GROWTH', accent: 'cyan' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.2 });
                return { bloom: 0.6, halation: 0.05, ca: 0.25 + f.audio.impact, vignette: 0.55, threshold: 0.9 };
            }
        };
    });

    /* ───────────── 湖面 lake（平涂全身站在夜湖上，倒影、涟漪、两侧枝丫剪影、身后空心大字） ───────────── */

    // 左上「小字一行 + 巨字」：关键词之前的词做小字，关键词起做巨字（中文取最后几个字）
    const labelAndWord = (line, { wide = false } = {}) => {
        const upper = isLatin(line.fullText);
        const words = wordsOf(line);
        let key = keyWord(line);
        if (key < 0) key = 0;
        if (!upper) {
            // 中文：从后往前取，大字至少 4 个字、最多 8 个字（短句整句都做大字）
            let n = 0, k = words.length;
            while (k > 0 && n + [...(words[k - 1].text || '').trim()].length <= 8) { n += [...(words[k - 1].text || '').trim()].length; k -= 1; }
            if (n < 4 && k > 0) k -= 1;
            key = [...line.fullText.replace(/\s/g, '')].length <= 8 ? 0 : k;
        }
        if (upper && !wide) {
            // 英文：整句做小标签，只把重词（太短就带上下一个词）放大，像原版 MAY YOUR PATH BE / CLEAR
            const n = (words[key]?.core || words[key]?.text || '').length < 4 && words[key + 1] ? 2 : 1;
            return { upper, pre: words.map(w => w.text).join('').trim(), big: words.slice(key, key + n) };
        }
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
        // 平静的暗水：只有很淡的大块微光慢慢晃（不画密密的横纹）
        float n = fbm(vec2(px.x * 0.003, px.y * 0.022 / (0.2 + d) - uT * 0.12));
        col += vec3(0.016, 0.028, 0.06) * smoothstep(0.5, 0.85, n) * (1.0 - d * 0.7);
        // 星星在水里的倒影
        float rx = abs(px.x - uStar.x);
        col += vec3(0.4, 0.6, 1.0) * exp(-rx * rx / 30.0) * exp(-(px.y - hy) / 160.0) * 0.12 * (0.6 + 0.4 * sin(px.y * 0.5 - uT * 3.0));
    }
    // 远处一线地平线和远山
    float hill = hy - 18.0 - 14.0 * sin(px.x * 0.004 + 1.3) - 8.0 * sin(px.x * 0.011);
    col = mix(col, vec3(0.006, 0.008, 0.02), step(hill, px.y) * step(px.y, hy));
    col += vec3(0.2, 0.32, 0.55) * exp(-pow((px.y - hy) / 1.2, 2.0)) * 0.25;
    vec2 sc = floor(px / 3.0);
    col += vec3(0.7) * step(0.999, hash12(sc)) * step(px.y, hill) * 0.5;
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
                const cx = W * 0.5, fy = H * 0.74;
                // 水面上的同心圆：几圈静的 + 每拍荡开一圈
                for (let i = 1; i <= 6; i += 1) {
                    const r = W * (0.045 + 0.075 * (i - 1) + 0.012 * (i - 1) * (i - 1));
                    b.strokeStyle = rgba('cyan', 0.5 - i * 0.06); b.lineWidth = 1.2;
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
                    const fh = H * (soar ? 0.5 : 0.38), fw = fh * art.w / art.h;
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
                    const fa = prog(lt, 0, 0.8);
                    if (!P.util.neonFigure(a, b, eng, fig, fx, top, fw, fh, { alpha: fa, fill: 0.32, tint: soar ? '#ff9cc8' : '#9fe8ff' })) {
                        P.util.drawCel(a, b, art, fx, top, fw, fh, { glow: 0.6, tint: soar ? '#ff9cc8' : '#9fe8ff', alpha: fa });
                    }
                    if (soar) {
                        const ry = top + fh * 0.5, rr = fw * 0.95;
                        b.strokeStyle = rgba('cyan', 0.95); b.lineWidth = 2.5;
                        b.beginPath(); b.ellipse(cx, ry, rr, rr * 0.2, 0, 0, Math.PI); b.stroke();
                    }
                }
                // 左上：小字 + 空心巨字（唱到的字填上颜色）
                if (line) {
                    const { upper, pre, big } = labelAndWord(line);
                    const x = W * 0.035, y0 = H * 0.25;
                    a.save(); a.globalAlpha = k;
                    a.font = font('mono', 12, 700); a.fillStyle = rgba(soar ? 'pink' : 'bone', 0.8);
                    if (pre) a.fillText(fitStr(a, display(pre, true), W * 0.5), x + 3, y0);
                    const text = big.map(w => display(w.text, upper)).join('');
                    const size = fit(a, text, 'display', 900, W * 0.5, H * 0.13, 30);
                    // 原版湖面的巨字是空心的（BRANCHES / SOAR 只有一圈描边），唱到的字也只是描边变亮、里面透一点
                    const col = soar ? 'pink' : '#5f7fb4';
                    P.util.typeWords(a, big, t, x, y0 + size * 0.95, { size, fill: rgba(col, soar ? 0.22 : 0.14), outline: rgba(col, soar ? 0.6 : 0.5), upper, pop: false });
                    // 唱到的字再描一圈亮边（描边才是这一镜的字）
                    let sungTo = 0;
                    big.forEach((w) => { if (t >= w.start - 0.03) sungTo += E.graphemes(display(w.text, upper)).length; });
                    if (sungTo) {
                        const gs = E.graphemes(text).slice(0, sungTo).join('');
                        a.font = font('display', size, 900); a.lineJoin = 'round';
                        const st = rgba(soar ? 'pink' : '#8fb0e0', 0.9), lw = Math.max(1.2, size * 0.022), sk = Math.round(Math.hypot(a.getTransform().a, a.getTransform().b) * 4) / 4 || 1;
                        let gx = x;
                        for (const g of E.graphemes(gs)) { const wd = a.measureText(g).width; if (g.trim()) { const o = P.util.hollow(g, a.font, wd, size, st, sk, lw); a.drawImage(o, gx - o.pad, y0 + size * 0.95 - o.base, o.w, o.h); } gx += wd; }
                    }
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
        // 原版云海是平灰底上稀疏的小云头，不是满屏条纹
        float ridge = smoothstep(0.48, 0.86, n * 0.65 + m * 0.45);
        // 朝光的一面亮：用沿视线方向的差分当坡度
        float slope = clamp((n - n2) * 14.0, -1.0, 1.0);
        ridge = clamp(ridge * (0.75 + 0.5 * slope), 0.0, 1.0);
        float dist = clamp((px.y - hy) / (Hh - hy), 0.0, 1.0);
        vec3 lo = mix(vec3(0.125, 0.125, 0.13), vec3(0.02, 0.02, 0.026), uDark), hi = vec3(0.34, 0.34, 0.36);
        float under = smoothstep(0.0, 0.6, -slope) * smoothstep(0.3, 0.6, n * 0.65 + m * 0.45);
        col = mix(lo, hi, ridge * (0.45 + 0.55 * (1.0 - dist)));
        col *= 1.0 - under * 0.45;
        col = mix(col, vec3(0.15, 0.15, 0.16), exp(-(px.y - hy) / 70.0) * 0.92); // 远处云头糊进地平线的雾里
        // 场景是线性色，经 gamma 后压暗要狠一点才看得出（原版这一镜近乎纯黑，只剩云头受光）
        col *= 1.0 - uDark * (0.72 + dist * 0.2);
        col += vec3(0.5, 0.5, 0.54) * uDark * pow(ridge, 3.0) * 0.12 * (1.0 - dist);
    } else {
        col = mix(col, vec3(0.15, 0.15, 0.16), exp(-(hy - px.y) / 26.0) * 0.9);
        col *= 1.0 - uDark * 0.88;
    }
    // 星：核 + 光晕 + 水平拉丝
    vec2 d = px - uStar;
    float r = length(d);
    // 原版的星是一团粉白的菱形柔光，十字芒很短
    vec3 starCol = vec3(1.0, 0.82, 0.94);
    float dm = abs(d.x) * 0.8 + abs(d.y) * 1.1;
    col += starCol * (exp(-r * r / (40.0 * uFlare)) * 6.0 + exp(-dm / (34.0 * uFlare)) * 0.9 + exp(-r / 200.0) * 0.1 * (1.0 - uDark));
    col += vec3(0.9, 0.5, 0.75) * exp(-dm / (90.0 * uFlare)) * 0.32;
    col += starCol * exp(-abs(d.y) / 2.0) * exp(-abs(d.x) / (110.0 * uFlare)) * 0.9;
    col += starCol * exp(-abs(d.x) / 2.5) * exp(-abs(d.y) / (55.0 * uFlare)) * 0.5;
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 }, uHorizon: { value: 300 }, uStar: { value: new eng.T.Vector2() }, uFlare: { value: 1 }, uDark: { value: 0 } });
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const v = f.entry.variant;
                const star = [W * 0.5, H * (v === 1 ? 0.56 : 0.64)];
                const flare = 0.8 + f.audio.impact * 0.8 + Math.sin(t * 1.7) * 0.08 + prog(lt, 0, 0.6) * 0.2;
                bg.set({ uT: t, uHorizon: H * (v === 1 ? 0.28 : 0.2), uStar: star, uFlare: flare, uDark: v === 1 ? 1 : 0 }).render(out);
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
                    P.util.typeWords(a, big, t, x, y0 + size * 0.95, { size, fill: rgba('bone', 1), outline: 'rgba(228,230,238,0.6)', upper });
                    a.restore();
                }
                P.util.plateFrame(a, f, W, H, { tag: 'STARRY OCEAN', accent: 'pink' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.3 });
                return { bloom: v === 1 ? 0.6 : 0.8, halation: 0.05, vignette: v === 1 ? 0.75 : 0.5, threshold: 0.9, grain: 0.6 };
            }
        };
    });

    /* ───────────── 雪落鼻尖 snowtouch（侧脸仰头，一片雪花停在鼻尖；左上两行小字，关键词粉色） ───────────── */

    P.register('snowtouch', (ctx) => {
        let handSprite = null;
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
                // 星形小雪花（六根细枝，带小叉），慢慢飘、慢慢转；原版这一镜四周散着的就是这种，不是圆点
                {
                    const R = P.util.rng(77 + f.entry.index);
                    b.lineCap = 'round';
                    for (let i = 0; i < 16; i += 1) {
                        const sx = W * (0.06 + 0.88 * R()), sy0 = H * R(), sp = 6 + 10 * R(), r = H * (0.007 + 0.011 * R()), al = 0.35 + 0.45 * R(), rs = (R() - 0.5) * 0.6;
                        const sy = (sy0 + lt * sp) % (H * 1.05), x0 = sx + Math.sin(lt * 0.4 + i) * 8;
                        const pink = i % 7 === 3;
                        b.strokeStyle = pink ? rgba('pink', al) : `rgba(228,232,244,${al})`; b.lineWidth = 1;
                        b.save(); b.translate(x0, sy); b.rotate(lt * rs + i);
                        b.beginPath();
                        for (let k = 0; k < 6; k += 1) {
                            const c = Math.cos(k * Math.PI / 3), s2 = Math.sin(k * Math.PI / 3);
                            b.moveTo(0, 0); b.lineTo(c * r, s2 * r);
                            const mx = c * r * 0.6, my = s2 * r * 0.6, q = r * 0.3;
                            b.moveTo(mx, my); b.lineTo(mx + Math.cos(k * Math.PI / 3 + 0.7) * q, my + Math.sin(k * Math.PI / 3 + 0.7) * q);
                            b.moveTo(mx, my); b.lineTo(mx + Math.cos(k * Math.PI / 3 - 0.7) * q, my + Math.sin(k * Math.PI / 3 - 0.7) * q);
                        }
                        b.stroke(); b.restore();
                    }
                }
                const has = ctx.art?.touchSnow?.ready;
                const fig = has ? P.util.figure(ctx, eng, 'touchSnow', 'bust', P.util.BUST) : P.util.figure(ctx, eng, 'bustSide', 'bust', P.util.BUST);
                const art = fig.art;
                if (art) {
                    const push = prog(lt, 0, Math.max(4, f.entry.end - f.entry.start), ease.inOutSine);
                    const hands = ctx.art?.handsReach;
                    const h = H * ((hands?.ready ? 0.94 : 1.02) + 0.05 * push), w = h * art.w / art.h;
                    // 有手的插画时：Nova 挪到左边、面朝右，手从右边伸过来（原版构图的镜像，免得翻转人物把徽章字也翻了）
                    const x = (hands?.ready ? W * 0.47 - w * 0.8 : W * 0.97 - w) + (1 - prog(lt, 0, 1, ease.outCubic)) * 40, y = H - h + H * 0.03;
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
                        // 冬夜呼气：嘴边（约 0.83, 0.495）
                        E.breath(b, x + w * (0.83 - box[0]) / (box[2] - box[0]), y + h * (0.495 - box[1]) / (box[3] - box[1]), h, t);
                        if (hands?.ready) {
                            // 一只手从右边伸进来，指尖慢慢靠近鼻尖那片雪，停在差一点的地方（取手的插画右半边）
                            const im = hands.img, cx0 = im.width * 0.5, cw = im.width * 0.5, ch = im.height * 0.5, cy0 = im.height * 0.25;
                            const hw = W * 0.42, hh = hw * ch / cw;
                            const near = prog(lt, 0.2, Math.max(3, (f.entry.end - f.entry.start) * 0.7), ease.outCubic);
                            const tipX = sx + 26 + (1 - near) * W * 0.2, tipY = sy + 6;
                            const hx = tipX - hw * 0.02, hy = tipY - hh * ((im.height * 0.477 - cy0) / ch);
                            // 手的插画皮肤是透明的（只有线），在夜里改成白色发光线稿；袖口照原色画
                            const cut = 0.68, al = prog(lt, 0, 0.8);
                            // 白色发光手和它的柔光只算一次（滤镜+阴影每帧现算要几十毫秒），之后每帧只贴图
                            const sc = eng.size.scale, pad = 24, sw = hw * cut, key = `${sw.toFixed(1)}x${hh.toFixed(1)}@${sc.toFixed(3)}`;
                            if (handSprite?.key !== key || handSprite.im !== im) {
                                const mk = (fx, twice, glow) => {
                                    const c = document.createElement('canvas');
                                    c.width = Math.ceil((sw + pad * 2) * sc); c.height = Math.ceil((hh + pad * 2) * sc);
                                    const g = c.getContext('2d');
                                    g.setTransform(sc, 0, 0, sc, pad * sc, pad * sc); g.filter = fx;
                                    if (glow) { g.shadowColor = 'rgba(255,150,200,0.9)'; g.shadowBlur = 14; }
                                    for (let n = twice ? 2 : 1; n > 0; n -= 1) g.drawImage(im, cx0, cy0, cw * cut, ch, 0, 0, sw, hh);
                                    return c;
                                };
                                handSprite = { key, im, line: mk('brightness(0) invert(1)', true, true), soft: mk('brightness(0) invert(1) blur(2px)', false, false) };
                            }
                            a.save(); a.globalAlpha = al; a.drawImage(handSprite.line, hx - pad, hy - pad, sw + pad * 2, hh + pad * 2); a.restore();
                            b.save(); b.globalAlpha = al * 0.8; b.drawImage(handSprite.soft, hx - pad, hy - pad, sw + pad * 2, hh + pad * 2); b.restore();
                            a.save(); a.globalAlpha = al;
                            a.drawImage(im, cx0 + cw * cut, cy0, cw * (1 - cut), ch, hx + hw * cut, hy, hw * (1 - cut), hh);
                            a.restore();
                        }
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
                        let px = ctx.art?.handsReach?.ready && ctx.art?.touchSnow?.ready ? W * 0.6 : W * 0.07;
                        r.forEach((w) => {
                            a.font = font('sans', size, 700);
                            const s = display(w.text, false);
                            const on = P.util.sung(w, t);
                            const kw = words[key];
                            const isKey = !!kw && w.start === kw.start && w.text === kw.text;
                            a.fillStyle = rgba(isKey ? 'pink' : 'bone', 0.25 + 0.75 * on);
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
                // 夜里在下的细雪：远处小点慢慢落，近处几片大的失焦雪花
                {
                    const R = P.util.rng(907);
                    for (let i = 0; i < 70; i += 1) {
                        const near = i >= 62, sp = near ? 0.09 + 0.05 * R() : 0.025 + 0.035 * R(), x0 = R(), ph = R(), r = near ? 9 + 9 * R() : 1 + 1.5 * R();
                        const u = (ph + t * sp) % 1, x = W * ((x0 + Math.sin(t * 0.5 + i) * 0.01 + u * 0.05) % 1), y = H * (u * 1.1 - 0.05);
                        if (near) { const g = b.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba('bone', 0.32)); g.addColorStop(1, rgba('bone', 0)); b.fillStyle = g; } else b.fillStyle = rgba('bone', 0.8);
                        b.beginPath(); b.arc(x, y, r, 0, Math.PI * 2); b.fill();
                    }
                }
                // 天上一颗十字星
                const sx = W * 0.82, sy = H * 0.3, st = 0.6 + 0.4 * Math.sin(t * 1.3) + f.audio.impact;
                b.strokeStyle = rgba('bone', 0.9); b.lineWidth = 1.5;
                b.beginPath(); b.moveTo(sx - 16 * st, sy); b.lineTo(sx + 16 * st, sy); b.moveTo(sx, sy - 16 * st); b.lineTo(sx, sy + 16 * st); b.stroke();
                const g2 = b.createRadialGradient(sx, sy, 0, sx, sy, 18); g2.addColorStop(0, rgba('bone', 1)); g2.addColorStop(1, rgba('pink', 0));
                b.fillStyle = g2; b.beginPath(); b.arc(sx, sy, 18, 0, Math.PI * 2); b.fill();
                // Nova 站在左下：深色剪影 + 青色发光描线（原版城市镜那种夜里的轮廓人）
                const sf = P.util.figure(ctx, eng, 'standFull', 'full', P.util.FULL);
                const fig = sf.art;
                if (fig) {
                    const h = H * 0.5, w = h * fig.w / fig.h, x = W * 0.16, y = H - h * 0.92, al = prog(lt, 0, 1);
                    if (!P.util.neonFigure(a, b, eng, sf, x, y, w, h, { alpha: al, fill: 0.3, tint: '#7ef0ff', stops: [[0, '#e8fdff'], [0.6, '#7ef0ff'], [1, '#41e2ff']] })) {
                        P.util.drawCel(a, b, fig, x, y, w, h, { glow: 0.6, tint: '#7ef0ff', alpha: al });
                    }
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
                } else {
                    // 间奏里没在唱：引上一句当回声，右下角倒数下一句
                    let echo = null; for (const l of (f.lines || [])) if (l.startTime < t) echo = l;
                    const nextL = (f.lines || []).find(l => l.startTime > t);
                    const k = prog(lt, 0.4, 1.6);
                    a.save(); a.globalAlpha = k; a.textAlign = 'right';
                    const q = echo ? echo.fullText : String(f.track.title || '');
                    const size = fit(a, q, 'serif', 400, W * 0.4, H * 0.04, 18, 'italic');
                    a.font = font('serif', size, 400, 'italic'); a.fillStyle = rgba('bone', 0.8);
                    a.fillText(q, W * 0.95, H * 0.24);
                    a.font = font('serif', size * 0.6, 400, 'italic'); a.fillStyle = rgba('pink', 0.8);
                    a.fillText(echo ? '— an echo from the last verse' : (f.track.artist || ''), W * 0.95, H * 0.24 + size * 1.1);
                    if (nextL) hud.label(a, `NEXT LINE IN ${(nextL.startTime - t).toFixed(1)}s`, W * 0.95, H * 0.24 + size * 1.1 + 22, { size: 9, align: 'right', colour: rgba('gold', 0.8) });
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
    col -= vec3(0.085, 0.085, 0.07) * pxLine(55.0 - rings, 1.0);
    float ang = atan(px.y - c.y, px.x - c.x);
    float spokes = abs(mod(ang * 12.0 / 3.14159, 1.0) - 0.5) * r * 0.26;
    col -= vec3(0.06, 0.06, 0.05) * pxLine(spokes, 1.0) * step(80.0, r);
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
                a.fillStyle = 'rgba(30,28,36,0.92)'; a.fillRect(W * 0.165, H * 0.08, W * 0.8, 22);
                a.font = font('mono', 10, 700); a.fillStyle = '#efe8da';
                a.fillText(`CELESTIAL ATLAS  //  PLATE ${String(f.entry.index + 1).padStart(3, '0')}  //  NOVA (PINK) & VOYAGER (CYAN) CONVERGENCE`, W * 0.175, H * 0.08 + 15);
                a.textAlign = 'right'; a.fillText('EPOCH: SNOWFALL REUNION  ·  SCALE 1 : 10^9', W * 0.955, H * 0.08 + 15); a.textAlign = 'left';
                // 两条航迹：粉（Nova）和青（Voyager）从左边两头出发、交错着往右上收，盖章那一刻汇合
                {
                    const dur = f.entry.end - f.entry.start, M = [W * 0.86, H * 0.3];
                    const pk = prog(lt, 0.3, Math.max(1.5, dur * 0.55), ease.inOutSine);
                    const bz = (p, s) => { const u = 1 - s; return [0, 1].map(i => u * u * u * p[0][i] + 3 * u * u * s * p[1][i] + 3 * u * s * s * p[2][i] + s * s * s * M[i]); };
                    const PATHS = [[[[W * 0.05, H * 0.2], [W * 0.3, H * 0.98], [W * 0.62, H * 0.02]], '224,69,122', 'NOVA'], [[[W * 0.08, H * 0.96], [W * 0.36, H * 0.12], [W * 0.64, H * 0.9]], '30,150,190', 'VOYAGER']];
                    a.save(); a.lineWidth = 1.6; a.setLineDash([7, 6]); a.lineDashOffset = -t * 18;
                    PATHS.forEach(([pts, rgb, name]) => {
                        a.strokeStyle = `rgba(${rgb},0.7)`; a.beginPath();
                        for (let i = 0; i <= 60; i += 1) { const [x, y] = bz(pts, pk * i / 60); if (i) a.lineTo(x, y); else a.moveTo(x, y); }
                        a.stroke();
                        if (pk > 0 && pk < 1) {
                            const [x, y] = bz(pts, pk);
                            a.setLineDash([]); a.fillStyle = `rgba(${rgb},0.95)`; a.beginPath(); a.arc(x, y, 4, 0, Math.PI * 2); a.fill();
                            a.font = font('mono', 9, 700); a.fillText(name, x + 8, y - 6); a.setLineDash([7, 6]);
                        }
                    });
                    if (pk >= 1) { // 汇合点：一圈往外扩的细环
                        const q = clamp((lt - Math.max(1.5, dur * 0.55)) / 0.8);
                        a.setLineDash([]); a.strokeStyle = `rgba(224,69,122,${0.8 * (1 - q)})`; a.beginPath(); a.arc(M[0], M[1], 4 + q * 40, 0, Math.PI * 2); a.stroke();
                        a.fillStyle = 'rgba(38,35,44,0.9)'; a.beginPath(); a.arc(M[0], M[1], 4, 0, Math.PI * 2); a.fill();
                        a.font = font('mono', 9, 700); a.fillText('RENDEZVOUS', M[0] + 10, M[1] + 4);
                    }
                    a.restore();
                }
                const line = f.line;
                if (line) {
                    const k = P.util.lineIn(f, line);
                    const upper = isLatin(line.fullText);
                    // 中文整句都做大字（两排），英文前半句做小标签、后半句大字
                    const lw = labelAndWord(line, { wide: true });
                    const pre = upper ? lw.pre : '', big = upper ? lw.big : wordsOf(line);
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


})(window);
