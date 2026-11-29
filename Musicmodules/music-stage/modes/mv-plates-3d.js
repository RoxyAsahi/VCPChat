/*
 * 映画（mv）舞台的分镜库（二）：3D 水晶、线框隧道、尾声雪夜。
 * 约定同 mv-plates.js。
 */
(function (global) {
    'use strict';

    const E = global.MusicStageMvEngine;
    const P = global.MusicStageMvPlates;
    const { clamp, lerp, ease, prog, rgba, font, hud, wordsOf, fit, isLatin, linear } = E;
    const { drawLine, keyWord, lineIn, translationOf, display, fitStr } = P.util;

    /* ───────────── 3D 水晶 crystal（刻纹八面体 + 绳纹圆环 + 小八面体 + 右上 HUD 框） ───────────── */

    // 刻纹：每个面一组细条纹（方向随面变），亮条银白、暗条近黑，边缘粉色菲涅尔
    const STRIPE_VS = `
varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec3 vFN;
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vL = position; vFN = normal;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
}`;
    const STRIPE_FS = `
uniform float uFreq; uniform vec3 uPink; uniform vec3 uCyan; uniform float uPulse;
varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec3 vFN;
void main() {
    vec3 n = normalize(vN);
    vec3 fn = normalize(vFN);
    vec3 dir = normalize(cross(fn, normalize(vec3(0.31, 1.0, 0.17) + fn.zxy * 0.6)));
    float s = sin(dot(vL, dir) * uFreq);
    float aa = fwidth(dot(vL, dir) * uFreq) * 1.2;
    float m = smoothstep(-aa, aa, s - 0.3);
    vec3 L1 = normalize(vec3(-0.5, 0.8, 0.6)), L2 = normalize(vec3(0.8, -0.2, 0.4));
    float d1 = max(dot(n, L1), 0.0), d2 = max(dot(n, L2), 0.0);
    float fr = pow(1.0 - max(dot(n, vV), 0.0), 3.0);
    vec3 silver = vec3(0.84, 0.83, 0.86) * (0.12 + 0.95 * d1) + uCyan * d2 * 0.25;
    vec3 col = mix(vec3(0.03, 0.025, 0.035), silver, m);
    col += uPink * fr * (0.45 + uPulse) * (0.4 + 0.6 * m);
    float spec = pow(max(dot(reflect(-L1, n), vV), 0.0), 30.0);
    col += vec3(1.0, 0.92, 0.96) * spec * m * 1.6;
    gl_FragColor = vec4(col, 1.0);
}`;
    // 绳纹圆环：沿环身斜着走的细纹
    const ROPE_FS = `
uniform vec3 uPink; uniform float uT; uniform float uPulse;
varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() {
    vec3 n = normalize(vN);
    // 细密的斜绞纹：远处自然糊成金属灰，近处看得见一股股
    float u = vUv.x * 2100.0 + vUv.y * 6.2831 * 7.0 - uT * 2.0;
    float aa = fwidth(u) * 1.2;
    float m = smoothstep(-aa, aa, sin(u) - 0.1);
    vec3 L1 = normalize(vec3(-0.5, 0.8, 0.6)), Lp = normalize(vec3(0.9, 0.35, 0.2));
    float d1 = max(dot(n, L1), 0.0);
    float fr = pow(1.0 - max(dot(n, vV), 0.0), 3.0);
    vec3 base = vec3(0.86, 0.85, 0.9) * (0.12 + 0.95 * d1);
    vec3 col = mix(base * 0.08, base, m);
    float spec = pow(max(dot(reflect(-L1, n), vV), 0.0), 18.0);
    col += vec3(1.0) * spec * (0.35 + 0.65 * m) * 0.9;
    col += uPink * (fr * 0.35 + pow(max(dot(n, Lp), 0.0), 3.0) * 0.55) * (0.8 + uPulse) * (0.3 + 0.7 * m);
    gl_FragColor = vec4(col, 1.0);
}`;
    const ROPE_VS = `
varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
}`;

    P.register('crystal', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(34, 16 / 9, 0.1, 100);
        const uni = () => ({ uFreq: { value: 175 }, uPink: { value: new T.Vector3(...linear('#ff5a9b')) }, uCyan: { value: new T.Vector3(...linear('#41e2ff')) }, uPulse: { value: 0 } });
        const gemMat = new T.ShaderMaterial({ uniforms: uni(), vertexShader: STRIPE_VS, fragmentShader: STRIPE_FS, extensions: { derivatives: true } });
        const smallMat = new T.ShaderMaterial({ uniforms: { ...uni(), uFreq: { value: 320 } }, vertexShader: STRIPE_VS, fragmentShader: STRIPE_FS, extensions: { derivatives: true } });
        const gemGeo = new T.OctahedronGeometry(1.25, 0).toNonIndexed();
        gemGeo.computeVertexNormals();
        gemGeo.scale(1, 1.25, 1);
        const gem = new T.Mesh(gemGeo, gemMat);
        scene.add(gem);
        const smallGeo = new T.OctahedronGeometry(0.26, 0).toNonIndexed();
        smallGeo.computeVertexNormals();
        const smalls = [];
        for (let i = 0; i < 5; i += 1) { const m = new T.Mesh(smallGeo, smallMat); scene.add(m); smalls.push(m); }
        const ropeMat = new T.ShaderMaterial({ uniforms: { uPink: { value: new T.Vector3(...linear('#ff5a9b')) }, uT: { value: 0 }, uPulse: { value: 0 } }, vertexShader: ROPE_VS, fragmentShader: ROPE_FS, extensions: { derivatives: true } });
        const ringGeo1 = new T.TorusGeometry(2.45, 0.16, 24, 300);
        const ringGeo2 = new T.TorusGeometry(2.05, 0.12, 20, 260);
        const ring1 = new T.Mesh(ringGeo1, ropeMat);
        const ring2 = new T.Mesh(ringGeo2, ropeMat);
        scene.add(ring1); scene.add(ring2);
        [gemGeo, gemMat, smallGeo, smallMat, ropeMat, ringGeo1, ringGeo2].forEach(eng.track);
        const bg = new eng.Pass(`
uniform vec2 uC;
void main() {
    vec2 px = fragPx();
    vec3 col = vec3(0.016, 0.014, 0.02);
    float r = length(px - uC);
    col += vec3(0.022, 0.008, 0.016) * exp(-r * r / 160000.0);
    gl_FragColor = vec4(col, 1.0);
}`, { uC: { value: new T.Vector2() } });

        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const impact = f.audio.impact;
                const v = f.entry.variant;
                bg.set({ uC: [W * 0.55, H * 0.5] }).render(out);
                camera.aspect = W / H;
                camera.setViewOffset(W, H, -W * 0.06, 0, W, H);
                camera.updateProjectionMatrix();
                const orbit = t * 0.1 + v * 1.7;
                // 先快推一下，再整镜慢慢贴近，结尾圆环冲出画面（原版水晶段的机位）
                const push = prog(lt, 0, 2.5, ease.outCubic);
                const creep = prog(lt, 0, Math.max(4, f.entry.end - f.entry.start), ease.inOutSine);
                const dist = 8.6 - push * 1.2 - creep * 1.6;
                camera.position.set(Math.sin(orbit) * dist, 0.9 + Math.sin(t * 0.21) * 0.5, Math.cos(orbit) * dist);
                camera.lookAt(0, 0, 0);
                const spin = t * 0.32;
                gem.rotation.set(0.35 + Math.sin(t * 0.3) * 0.15, spin, 0.2);
                const enter = prog(lt, 0, 0.9, ease.outBack);
                gem.scale.setScalar(0.5 + 0.5 * enter + impact * 0.06);
                ring1.rotation.set(1.1 + Math.sin(t * 0.23) * 0.2, 0.3 + t * 0.18, 0.5);
                ring2.rotation.set(0.2, -0.6 + Math.cos(t * 0.19) * 0.3, 1.25 + t * 0.12);
                smalls.forEach((m, i) => {
                    const a = t * (0.25 + i * 0.04) + i * 1.26;
                    const r = 2.9 + (i % 2) * 0.6;
                    m.position.set(Math.cos(a) * r, Math.sin(a * 1.3 + i) * 1.4, Math.sin(a) * r);
                    m.rotation.set(t * 0.6 + i, t * 0.8, i);
                    m.scale.setScalar((0.7 + (i % 3) * 0.35) * enter);
                });
                gemMat.uniforms.uPulse.value = impact * 1.5;
                ropeMat.uniforms.uT.value = t;
                ropeMat.uniforms.uPulse.value = impact;
                eng.render3d(scene, camera, out);
                camera.clearViewOffset();

                const [la] = eng.layers;
                const a = la.clear();
                // 右上 HUD 框：笑脸（有 Q 版图就放 Q 版）
                const bx = W * 0.71, by = H * 0.12, bw = W * 0.12, bh = bw * 0.82;
                const kb = prog(lt, 0.3, 0.9, ease.outCubic);
                a.save();
                a.globalAlpha = kb;
                a.fillStyle = rgba('pink', 0.95); a.fillRect(bx, by - 16, bw * 0.38, 12);
                a.font = font('mono', 9, 700); a.fillStyle = '#16060c'; a.fillText('SPECIMEN  ·  ' + (v + 1), bx + 5, by - 6.5);
                a.strokeStyle = rgba('bone', 0.55); a.lineWidth = 1; a.strokeRect(bx, by, bw, bh);
                // 镜头后半：框里换成粉底的 Nova 半身（原版这里从笑脸换成人物特写）
                const portrait = lt > Math.max(1.5, (f.entry.end - f.entry.start) * 0.5) ? P.util.figure(ctx, eng, 'bustFront', 'bust', P.util.BUST).art : null;
                if (portrait) {
                    const pk = prog(lt, Math.max(1.5, (f.entry.end - f.entry.start) * 0.5), Math.max(1.5, (f.entry.end - f.entry.start) * 0.5) + 0.25);
                    a.save(); a.beginPath(); a.rect(bx + 1, by + 1, bw - 2, bh - 2); a.clip();
                    a.globalAlpha = pk; a.fillStyle = rgba('pink', 0.9); a.fillRect(bx, by, bw, bh);
                    const ph = bh * 1.25, pw = ph * portrait.w / portrait.h;
                    a.drawImage(portrait.canvas, bx + bw * 0.62 - pw / 2, by + bh * 0.04, pw, ph);
                    a.restore();
                    a.strokeStyle = rgba('bone', 0.8); a.lineWidth = 1; a.strokeRect(bx, by, bw, bh);
                } else {
                    const cx = bx + bw / 2, cy = by + bh / 2, r = bh * 0.3;
                    a.strokeStyle = rgba('bone', 0.9); a.lineWidth = 2;
                    a.beginPath(); a.arc(cx, cy, r, 0, Math.PI * 2); a.stroke();
                    a.beginPath(); a.arc(cx, cy + r * 0.05, r * 0.55, 0.15 * Math.PI, 0.85 * Math.PI); a.stroke();
                    const blink = (t % 3.2) < 0.12 ? 0.15 : 1;
                    a.fillStyle = rgba('bone', 0.95);
                    [-1, 1].forEach(sx => { a.beginPath(); a.ellipse(cx + sx * r * 0.33, cy - r * 0.22, r * 0.07, r * 0.13 * blink, 0, 0, Math.PI * 2); a.fill(); });
                }
                hud.label(a, 'UNIT ' + String(f.entry.index).padStart(2, '0') + '  ·  STABLE', bx + bw, by + bh + 14, { size: 9, align: 'right', colour: rgba('bone', 0.5) });
                a.restore();
                // 左侧小字栏
                ['STAR-01', 'CRYSTALLINE', 'STAR-02', 'SMILE LOCK', 'STAR-03', 'WORLD: ON'].forEach((s, i) => {
                    hud.label(a, s, W * 0.035, H * 0.27 + i * 14 + (i >> 1) * 8, { size: 9, colour: rgba(i % 2 ? 'bone' : 'pink', i % 2 ? 0.45 : 0.8) });
                });
                // 歌词：两排粗黑体，上排骨白实心、下排粉色描边→填色
                const line = f.line;
                if (line) {
                    const k = lineIn(f, line);
                    const upper = isLatin(line.fullText);
                    const maxW = W * 0.5;
                    const rows = P.util.splitRows(a, line, 100, 'display', upper);
                    const size = P.util.rowsFit(a, rows, maxW, H * 0.12, 'display', upper);
                    const x = W * 0.035, y = H * 0.62;
                    a.save();
                    a.globalAlpha = k;
                    const nxt = f.next && f.next.text ? display(f.next.text, true).slice(0, 48) : '';
                    hud.label(a, nxt ? 'NEXT · ' + nxt : 'LINE ' + String(line.index + 1).padStart(3, '0'), x + 2, y - size - 14, { size: 11, colour: rgba('cyan', 0.85) });
                    P.util.typeWords(a, rows[0], t, x, y, { size, fill: rgba('bone', 1), outline: rgba('bone', 0.4), upper });
                    if (rows[1].length) P.util.typeWords(a, rows[1], t, x, y + size * 0.98, { size, fill: rgba('pink', 1), outline: rgba('pink', 0.55), upper });
                    a.restore();
                }
                P.util.plateFrame(a, f, W, H, { tag: 'REFRACTION CHAMBER' });
                eng.comp(la.upload(), out);
                return { bloom: 0.2, halation: 0, ca: 0.2 + impact * 1.0, vignette: 0.7, threshold: 1.2, grain: 0.15 };
            }
        };
    });

    /* ───────────── 黑洞 blackhole（吸积盘 + 光子环 + 歌词绕着盘转） ───────────── */

    P.register('blackhole', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const pass = new eng.Pass(`
uniform float uT; uniform vec2 uC; uniform float uR; uniform float uTilt; uniform float uPulse;
float disk(vec2 q, float a0) {
    float rd = length(q);
    float band = smoothstep(1.15, 1.35, rd) * (1.0 - smoothstep(1.9, 2.7, rd));
    float ang = atan(q.y, q.x);
    float streak = 0.55 + 0.45 * sin(ang * 23.0 + rd * 31.0 - uT * 1.7 + a0) * sin(ang * 7.0 - rd * 12.0 + uT * 0.6);
    float inner = exp(-pow((rd - 1.3) / 0.08, 2.0));
    return band * (0.45 + 0.55 * streak) + inner * 1.4;
}
void main() {
    vec2 px = fragPx();
    vec2 p = (px - uC) / uR;
    float r = length(p);
    vec3 col = vec3(0.008, 0.007, 0.012);
    // 星点
    vec2 sc = floor(px / 3.0);
    float st = step(0.9965, hash12(sc));
    col += vec3(0.8) * st * 0.6 * (1.0 - exp(-r * r * 0.3));
    // 远处细圆
    for (int i = 0; i < 4; i++) {
        float fi = float(i);
        float rr = 1.8 + fi * 0.62;
        float arc = smoothstep(0.2, 0.6, sin(atan(p.y, p.x) + uT * (0.05 + fi * 0.03) + fi * 2.0) + 0.6);
        col += vec3(0.45, 0.42, 0.46) * (1.0 - smoothstep(0.0, 0.006, abs(r - rr))) * 0.35 * arc;
    }
    vec3 hot = vec3(1.0, 0.92, 0.82), warm = vec3(1.0, 0.55, 0.22);
    // 盘面（压扁的环）
    float c = cos(uTilt), s = sin(uTilt);
    vec2 pr = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
    vec2 q = vec2(pr.x, pr.y / 0.2);
    float dop = 0.65 + 0.55 * (-pr.x / max(0.3, length(q)));
    float dk = disk(q, 0.0) * dop;
    // 透镜弯过来的盘（光晕圈）
    float lens = exp(-pow((r - 1.12) / 0.1, 2.0)) * (0.55 + 0.45 * (-p.y / max(r, 0.01)) * 0.6 + 0.2 * sin(atan(p.y, p.x) * 9.0 - uT));
    float photon = exp(-pow((r - 1.02) / 0.012, 2.0));
    float hole = smoothstep(1.0, 0.97, r);
    vec3 back = mix(warm, hot, 0.5) * lens * 0.9 + hot * photon * 1.6;
    col += back * (1.0 - hole);
    col *= 1.0 - hole;
    // 盘的前半（pr.y > 0）盖在洞上，后半被洞挡住
    float front = step(0.0, pr.y);
    float vis = mix(1.0 - hole, 1.0, front);
    col += mix(warm, hot, clamp(dk - 0.6, 0.0, 1.0)) * dk * vis * (1.1 + uPulse * 0.6);
    // 外圈暖光
    col += warm * 0.06 * exp(-r * r * 0.35);
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 }, uC: { value: new T.Vector2() }, uR: { value: 300 }, uTilt: { value: 0 }, uPulse: { value: 0 } });

        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const v = f.entry.variant;
                // 整镜慢慢推近：开头环在画面中间，结尾环几乎撑满画面（原版黑洞那段的推镜）
                const R = H * (0.27 + 0.15 * prog(lt, 0, Math.max(4, f.entry.end - f.entry.start), ease.inOutSine));
                const cx = W * 0.5, cy = H * 0.5;
                const tilt = -0.12 + (v % 2) * 0.22 + Math.sin(t * 0.1) * 0.03;
                pass.set({ uT: t, uC: [cx, cy], uR: R, uTilt: tilt, uPulse: f.audio.impact }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                // 两颗绕洞的小星：粉、青，各带一段轨迹
                [['pink', 0.42, 0.0], ['cyan', 0.6, 2.4]].forEach(([c, rr, ph], i) => {
                    const ang = t * (0.5 + i * 0.2) + ph;
                    b.strokeStyle = rgba(c, 0.7); b.lineWidth = 1.5;
                    b.beginPath(); b.ellipse(cx, cy, R * rr, R * rr * 0.75, 0.3, ang - 1.6, ang); b.stroke();
                    const px = cx + Math.cos(0.3) * Math.cos(ang) * R * rr - Math.sin(0.3) * Math.sin(ang) * R * rr * 0.75;
                    const py = cy + Math.sin(0.3) * Math.cos(ang) * R * rr + Math.cos(0.3) * Math.sin(ang) * R * rr * 0.75;
                    const g = b.createRadialGradient(px, py, 0, px, py, 14);
                    g.addColorStop(0, rgba('bone', 1)); g.addColorStop(0.3, rgba(c, 0.9)); g.addColorStop(1, rgba(c, 0));
                    b.fillStyle = g; b.beginPath(); b.arc(px, py, 14, 0, Math.PI * 2); b.fill();
                });
                // 歌词沿盘面转：前半在洞前、后半被洞挡住
                const line = f.line;
                if (line) {
                    const k = lineIn(f, line);
                    const upper = isLatin(line.fullText);
                    const text = display(line.fullText, upper);
                    const unit = E.graphemes(text + '   ✦   ');
                    const words = wordsOf(line);
                    const rr = R * 1.62, sq = 0.2;
                    const size = Math.round(R * 0.2);
                    a.font = font('display', size, 900);
                    const unitW = unit.reduce((m, g) => m + a.measureText(g).width, 0);
                    const circ = Math.PI * 2 * rr;
                    // 一句不够绕一圈就重复，绕满整圈
                    const reps = Math.max(1, Math.floor(circ / Math.max(1, unitW)));
                    const gs = Array.from({ length: reps }, () => unit).flat();
                    const scale = circ / (unitW * reps);
                    let acc = 0;
                    const ct = Math.cos(tilt), st = Math.sin(tilt);
                    const sungAt = (gj) => {
                        const gi = gj % unit.length;
                        let idx = 0;
                        for (const w of words) {
                            const n = E.graphemes(display(w.text, upper)).length;
                            if (gi < idx + n) return w.start + (w.end - w.start) * ((gi - idx) / Math.max(1, n));
                            idx += n;
                        }
                        return Infinity;
                    };
                    gs.forEach((g, gi) => {
                        const wd = a.measureText(g).width * scale;
                        // 角度往回走：洞前那半圈从左往右读
                        const th = t * 0.22 - (acc + wd / 2) / rr + Math.PI * 0.5;
                        acc += wd;
                        if (!g.trim()) return;
                        const ex = Math.cos(th) * rr, ey = Math.sin(th) * rr * sq;
                        const x = cx + ct * ex - st * ey, y = cy + st * ex + ct * ey;
                        const front = Math.sin(th) > 0;
                        if (!front && Math.hypot(x - cx, y - cy) < R * 1.02) return;
                        const on = prog(t, sungAt(gi) - 0.05, sungAt(gi) + 0.1);
                        const depth = 0.55 + 0.45 * Math.sin(th);
                        const c = b;
                        c.save();
                        c.translate(x, y);
                        c.rotate(Math.atan2(Math.cos(th) * rr * sq, -Math.sin(th) * rr) + tilt + Math.PI);
                        c.scale(scale, scale * (0.45 + 0.35 * Math.abs(Math.sin(th))));
                        c.font = font('display', size, 900);
                        c.textAlign = 'center';
                        c.globalAlpha = k * depth;
                        c.fillStyle = on > 0 ? rgba('#ffd9a6', 0.35 + 0.65 * on) : rgba('#ffb070', 0.22);
                        c.fillText(g, 0, size * 0.35);
                        c.restore();
                    });
                }
                hud.label(a, 'SCHWARZSCHILD RADIUS  ·  ' + (R / H * 10).toFixed(2) + ' AU', W * 0.965, 52, { size: 10, align: 'right', colour: rgba('gold', 0.7) });
                hud.label(a, 'ACCRETION FLOW  ·  ' + (2.4 + f.audio.power).toFixed(2) + ' C', W * 0.965, 68, { size: 10, align: 'right', colour: rgba('bone', 0.4) });
                P.util.plateFrame(a, f, W, H, { tag: 'GRAVITATIONAL VEIL', accent: 'gold' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.6 });
                return { bloom: 0.32, halation: 0, ca: 0.2 + f.audio.impact * 0.8, vignette: 0.6, threshold: 1.0 };
            }
        };
    });

    /* ───────────── 线框隧道 tunnel ───────────── */

    P.register('tunnel', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(60, 16 / 9, 0.05, 200);
        // 敞开的长廊：地面格线、顶上一排灯板，两侧是线框楼块（原版那种城市长廊）
        const DEPTH = 60;
        const verts = [];
        const HW = 2.6, HH = 1.6;
        const seg = (x0, y0, z0, x1, y1, z1) => verts.push(x0, y0, -z0, x1, y1, -z1);
        for (let x = -HW; x <= HW + 1e-6; x += HW / 3) seg(x, -HH, 0, x, -HH, DEPTH);
        for (let z = 0; z < DEPTH; z += 1.5) seg(-HW, -HH, z, HW, -HH, z);
        for (let z = 2; z < DEPTH; z += 5) {
            const w = 1.1, d = 1.2;
            seg(-w, HH, z, w, HH, z); seg(-w, HH, z + d, w, HH, z + d); seg(-w, HH, z, -w, HH, z + d); seg(w, HH, z, w, HH, z + d);
        }
        const box = (x0, x1, h, z0, z1) => {
            const y0 = -HH, y1 = -HH + h;
            [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(([x, z], i, arr) => {
                const [nx, nz] = arr[(i + 1) % 4];
                seg(x, y0, z, nx, y0, nz); seg(x, y1, z, nx, y1, nz); seg(x, y0, z, x, y1, z);
            });
            // 楼层线
            for (let y = y0 + 0.6; y < y1; y += 0.6) { seg(x0, y, z0, x1, y, z0); const xi = Math.abs(x0) < Math.abs(x1) ? x0 : x1; seg(xi, y, z0, xi, y, z1); }
        };
        const BR = P.util.rng(5);
        for (const side of [-1, 1]) {
            let z = 0.5;
            while (z < DEPTH) {
                const d = 1.6 + BR() * 2.6, h = 1.8 + BR() * 4.5, w = 1.4 + BR() * 2.2, gap = 0.4 + BR() * 1.2;
                const xa = side * (HW + 0.3 + BR() * 0.4), xb = xa + side * w;
                box(Math.min(xa, xb), Math.max(xa, xb), h, z, z + d);
                z += d + gap;
            }
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.BufferAttribute(new Float32Array(verts), 3));
        const mat = new T.ShaderMaterial({
            transparent: true, depthWrite: false, blending: T.AdditiveBlending,
            uniforms: { uT: { value: 0 }, uA: { value: new T.Vector3(...linear('#7ec8ff')) }, uB: { value: new T.Vector3(...linear('#efe8dc')) }, uScroll: { value: 0 }, uPulse: { value: 0 } },
            vertexShader: `
uniform float uScroll; varying float vZ; varying float vRing;
void main() {
    vec3 p = position;
    vZ = -p.z;
    vRing = fract((vZ - uScroll) / 3.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
            fragmentShader: `
uniform vec3 uA; uniform vec3 uB; uniform float uPulse; varying float vZ; varying float vRing;
void main() {
    float fade = exp(-vZ * 0.05) * smoothstep(0.0, 1.5, vZ);
    float band = smoothstep(0.9, 1.0, vRing);
    vec3 col = mix(uA * 0.55, uB, band * 0.8) * fade * (0.7 + band * (1.4 + uPulse * 2.0));
    gl_FragColor = vec4(col, 1.0);
}`
        });
        const lines = new T.LineSegments(geo, mat);
        scene.add(lines);
        [geo, mat].forEach(eng.track);
        const bg = new eng.Pass(`
uniform vec3 uCol;
void main() { vec2 d = vUv - 0.5; gl_FragColor = vec4(uCol * (1.0 - dot(d, d) * 1.4), 1.0); }`, { uCol: { value: new T.Vector3() } });

        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const impact = f.audio.impact;
                bg.set({ uCol: linear('#0a0810') }).render(out);
                camera.aspect = W / H;
                camera.updateProjectionMatrix();
                const v = f.entry.variant;
                const sway = 0.25 + 0.1 * v;
                camera.position.set(Math.sin(t * 0.21) * sway, -0.3 + Math.cos(t * 0.17) * sway * 0.4, 3);
                camera.lookAt(Math.sin(t * 0.13) * 0.4, -0.1, -20);
                camera.rotation.z += Math.sin(t * 0.11) * 0.04 + (v === 2 ? 0.12 : 0);
                mat.uniforms.uScroll.value = t * 1.6;
                mat.uniforms.uPulse.value = impact;
                eng.render3d(scene, camera, out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                // 走廊尽头：粉色发光方门 + 门前一个小小的发光人影（要奔向的那个人）
                {
                    const vx = W * 0.5, vy = H * 0.5, pw = W * 0.045, ph = H * 0.12;
                    const pulse = 0.75 + 0.25 * Math.sin(t * 2.4) + f.audio.impact * 0.4;
                    b.save(); b.shadowColor = rgba('pink', 1); b.shadowBlur = 24;
                    b.strokeStyle = rgba('pink', 0.9 * pulse); b.lineWidth = 2.5; b.strokeRect(vx - pw / 2, vy - ph / 2, pw, ph);
                    b.restore();
                    const g = b.createRadialGradient(vx, vy, 0, vx, vy, W * 0.08); g.addColorStop(0, rgba('pink', 0.35 * pulse)); g.addColorStop(1, rgba('pink', 0));
                    b.fillStyle = g; b.fillRect(vx - W * 0.08, vy - W * 0.08, W * 0.16, W * 0.16);
                    const sf = ctx.art?.standFull?.ready ? P.util.figure(ctx, eng, 'standFull', 'full', P.util.FULL) : null;
                    if (sf?.art) {
                        const fh = H * 0.15, fw = fh * sf.art.w / sf.art.h;
                        P.util.neonFigure(a, b, eng, sf, vx - fw / 2, vy + ph / 2 - fh + H * 0.01, fw, fh, { fill: 0.2 });
                    }
                }
                const line = f.line;
                const k = prog(lt, 0.1, 0.7, ease.outCubic);
                // 吊在长廊里的指示牌：青框黑底，上面一条粉色编号条，里面是这句词
                const sw = W * 0.44, sh = H * 0.2;
                const sx = W / 2 - sw / 2 + Math.sin(t * 0.21) * -8, sy = H * 0.2 + (1 - k) * -40;
                a.save();
                a.globalAlpha = k;
                a.strokeStyle = rgba('bone', 0.35); a.lineWidth = 1;
                a.beginPath(); a.moveTo(sx + sw * 0.2, 0); a.lineTo(sx + sw * 0.2, sy); a.moveTo(sx + sw * 0.8, 0); a.lineTo(sx + sw * 0.8, sy); a.stroke();
                a.fillStyle = 'rgba(92,92,102,0.9)'; a.fillRect(sx, sy, sw, sh);
                a.strokeStyle = rgba('bone', 0.85); a.lineWidth = 3; a.strokeRect(sx, sy, sw, sh);
                a.fillStyle = rgba('pink', 0.95); a.fillRect(sx, sy, sw, 18);
                a.font = font('mono', 11, 700); a.fillStyle = '#16060c';
                a.fillText(`SECTOR ${String(f.entry.index).padStart(2, '0')}  //  ${line ? 'NOW PASSING' : 'INTERLUDE'}`, sx + 10, sy + 13);
                a.textAlign = 'right'; a.fillText('→ ' + hud.timecode(t), sx + sw - 10, sy + 13); a.textAlign = 'left';
                if (line) {
                    const upper = isLatin(line.fullText);
                    const size = fit(a, display(line.fullText, upper), 'display', 900, sw - 48, sh * 0.42, 22);
                    P.util.typeWords(a, wordsOf(line), t, W / 2, sy + 18 + (sh - 18) * 0.5 + size * 0.36, { size, align: 'center', fill: rgba('bone', 1), outline: 'rgba(230,226,236,0.45)', upper });
                } else {
                    const title = String(f.track.title || '').replace(/\.[a-z0-9]{2,4}$/i, '');
                    const size = fit(a, title, 'serif', 400, sw - 48, sh * 0.36, 20, 'italic');
                    a.font = font('serif', size, 400, 'italic'); a.fillStyle = rgba('pink', 0.95); a.textAlign = 'center';
                    a.fillText(title, W / 2, sy + 18 + (sh - 18) * 0.5 + size * 0.35);
                    const remain = Math.max(0, (f.next?.startTime ?? f.entry.end) - t);
                    a.font = font('mono', 12, 500); a.fillStyle = rgba('bone', 0.5);
                    a.fillText(`NEXT LINE IN ${remain.toFixed(1)} S`, W / 2, sy + sh + 22);
                    a.textAlign = 'left';
                }
                a.restore();
                // 长廊里奔跑的 Nova（插画在才画）
                if (ctx.art?.runFull?.ready) {
                    const run = P.util.figure(ctx, eng, 'runFull', 'full', P.util.FULL).art;
                    if (run) {
                        const h = H * 0.42, w = h * run.w / run.h;
                        const bob = Math.abs(Math.sin(t * 5.2)) * H * 0.012;
                        P.util.drawCel(a, null, run, W * 0.14 - (1 - k) * 80, H * 0.93 - h - bob, w, h, { glow: 0.6, tint: '#9fe8ff', alpha: k });
                    }
                }
                P.util.plateFrame(a, f, W, H, { tag: 'TRANSIT CORRIDOR', accent: 'cyan' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.4 });
                return { bloom: 0.7, halation: 0.15, ca: 0.25 + impact, vignette: 0.5 };
            }
        };
    });

    /* ───────────── 尾声雪夜 finale ───────────── */

    P.register('finale', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const sky = new eng.Pass(`
uniform float uT; uniform vec3 uTop; uniform vec3 uBottom; uniform vec3 uWarm; uniform vec2 uLight; uniform float uSnow;
float flake(vec2 px, float size, float speed, float seed) {
    vec2 q = px / size;
    q.y -= uT * speed;
    q.x += sin(q.y * 0.7 + seed) * 0.35 + uT * 0.05 * speed;
    vec2 cell = floor(q);
    vec2 f = fract(q) - 0.5;
    float h = hash12(cell + seed);
    vec2 o = vec2(hash12(cell + seed + 3.1), hash12(cell + seed + 9.7)) - 0.5;
    float r = length(f - o * 0.6);
    return step(0.78, h) * smoothstep(0.05 + 0.04 * h, 0.0, r);
}
void main() {
    vec2 px = fragPx();
    vec3 col = mix(uTop, uBottom, smoothstep(0.0, 1.0, vUv.y * -1.0 + 1.0));
    float d = length((px - uLight) / vec2(700.0, 420.0));
    col += uWarm * exp(-d * d * 2.0) * 0.9;
    // 远处暖色光斑
    for (int i = 0; i < 9; i++) {
        float fi = float(i);
        vec2 c = vec2(hash12(vec2(fi, 1.3)) * uRes.x / uScale, uRes.y / uScale * (0.55 + 0.25 * hash12(vec2(fi, 7.7))));
        float r = 30.0 + 50.0 * hash12(vec2(fi, 4.1));
        float b = smoothstep(r, r * 0.8, length(px - c));
        col += uWarm * b * 0.10 * (0.6 + 0.4 * sin(uT * 0.7 + fi));
    }
    float s = flake(px, 150.0, 0.22, 1.0) * 0.45 + flake(px, 95.0, 0.35, 7.0) * 0.7 + flake(px, 62.0, 0.55, 13.0);
    col += vec3(1.0, 0.97, 0.95) * s * 0.9 * uSnow;
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 }, uTop: { value: new T.Vector3() }, uBottom: { value: new T.Vector3() }, uWarm: { value: new T.Vector3() }, uLight: { value: new T.Vector2() }, uSnow: { value: 1 } });

        let card = null;
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                // 够长的纯片尾：后半段换成暗底片尾卡（前一镜先淡到黑）
                const dur = f.entry.end - f.entry.start, sw = dur * 0.45;
                if (!f.line && dur >= 14 && P.get('endcard')) {
                    if (lt >= sw) { card = card || P.get('endcard')(ctx); return card.render({ ...f, lt: lt - sw }, out); }
                }
                const dark = !f.line && dur >= 14 ? clamp((lt - (sw - 0.8)) / 0.8) : 0;
                sky.set({ uT: t, uTop: linear('#0c0a1c'), uBottom: linear('#2a1626'), uWarm: linear('#ff9a4a').map(v => v * 0.6), uLight: [f.line ? W * 0.5 : W * 0.62, H * 0.85], uSnow: 1 }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                // 平涂 Nova 半身，暖色外发光，慢慢推近
                // 远处的冬夜城（插画在才画）：上沿渐隐，压暗
                const city = ctx.art?.city;
                if (city?.ready) {
                    if (!city.faded) {
                        const img = city.img, c = document.createElement('canvas');
                        c.width = 1600; c.height = Math.round(1600 * img.height / img.width * 0.55);
                        const g = c.getContext('2d');
                        g.drawImage(img, 0, img.height * 0.45, img.width, img.height * 0.55, 0, 0, c.width, c.height);
                        g.globalCompositeOperation = 'destination-in';
                        const gr = g.createLinearGradient(0, 0, 0, c.height);
                        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.35, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
                        g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
                        city.faded = c;
                    }
                    const ch = W * city.faded.height / city.faded.width;
                    a.save(); a.globalAlpha = 0.55; a.drawImage(city.faded, 0, H - ch, W, ch);
                    a.fillStyle = 'rgba(10,6,20,0.35)'; a.fillRect(0, H - ch, W, ch); a.restore();
                }
                const cat = ctx.art?.withCat?.ready;
                const art = (cat ? P.util.figure(ctx, eng, 'withCat', 'bust', P.util.BUST) : P.util.figure(ctx, eng, 'bustSide', 'bust', P.util.BUST)).art;
                if (art) {
                    const push = prog(lt, 0, Math.max(6, f.entry.end - f.entry.start), ease.inOutSine);
                    const h = H * ((cat ? (f.line ? 0.54 : 0.74) : 0.9) + 0.06 * push), w = h * art.w / art.h;
                    const x = (f.line ? W * 0.5 : W * 0.66) - w / 2, y = H - h + (1 - prog(lt, 0, 1.6, ease.outCubic)) * 30;
                    P.util.drawCel(a, b, art, x, y, w, h, { glow: 0.65, tint: '#ffc78a', alpha: prog(lt, 0, 1.2) });
                }
                const line = f.line;
                const k = line ? lineIn(f, line) : 0;
                a.save();
                if (line) {
                    a.globalAlpha = k;
                    const words = wordsOf(line);
                    const key = keyWord(line);
                    const upper = isLatin(line.fullText);
                    // 原版雪夜那种：居中，上面一行斜体衬线小字，下面两排粗黑大字（上排骨白、下排金色，没唱到的空心）
                    let kidx = key < 0 ? 0 : key;
                    if (!upper) kidx = P.util.cjkTail(words);
                    const pre = words.slice(0, kidx).map(w => w.text).join('').trim();
                    const big = words.slice(kidx);
                    a.font = font('display', 100, 900);
                    const ws = big.map(w => a.measureText(display(w.text, upper)).width);
                    const tot = ws.reduce((m, v) => m + v, 0);
                    let acc = 0, cut = big.length;
                    for (let i = 1; i < big.length; i += 1) { acc += ws[i - 1]; if (acc >= tot / 2) { cut = i; break; } }
                    const rows = [big.slice(0, cut), big.slice(cut)].filter(r => r.length);
                    const size = P.util.rowsFit(a, rows, W * 0.62, H * 0.11, 'display', upper);
                    const y0 = H * 0.16;
                    if (pre) { a.font = font('serif', 26, 400, 'italic'); a.fillStyle = rgba('bone', 0.85); a.textAlign = 'center'; a.fillText(fitStr(a, pre, W * 0.6), W / 2, y0); a.textAlign = 'left'; }
                    const cols = ['bone', 'gold'];
                    rows.forEach((r, i) => {
                        a.font = font('display', size, 900);
                        const wsum = r.reduce((m, w) => m + a.measureText(display(w.text, upper)).width, 0);
                        P.util.typeWords(a, r, t, W / 2 - wsum / 2, y0 + 18 + size * (0.9 + i), { size, fill: rgba(cols[i], 1), outline: rgba(cols[i], 0.5), upper });
                    });
                    const tr = translationOf(line);
                    if (tr) { a.font = font('sans', 16, 500); a.fillStyle = rgba('bone', 0.55); a.textAlign = 'center'; a.fillText(fitStr(a, tr, W * 0.5), W / 2, H * 0.95); a.textAlign = 'left'; }
                } else {
                    // 片尾字卡：细框里 FIN. / 曲名 / 歌手 / 一条细线
                    const kk = prog(lt, 0.5, 2.0, ease.outCubic);
                    const cx = W * 0.07, cy = H * 0.3, cw = W * 0.36, ch = H * 0.36;
                    a.globalAlpha = kk;
                    a.strokeStyle = rgba('bone', 0.35); a.lineWidth = 1; a.strokeRect(cx, cy, cw, ch);
                    a.fillStyle = rgba('gold', 0.95); a.fillRect(cx, cy - 18, 120, 14);
                    a.font = font('mono', 10, 700); a.fillStyle = '#1a1004'; a.fillText('END CARD  ·  FIN.', cx + 6, cy - 7.5);
                    a.font = font('serif', 26, 400, 'italic'); a.fillStyle = rgba('bone', 0.75);
                    a.fillText('thank you for listening', cx + 28, cy + 52);
                    const title = String(f.track.title || '').replace(/\.[a-z0-9]{2,4}$/i, '');
                    const size = fit(a, display(title, isLatin(title)), 'display', 900, cw - 56, 92, 28);
                    a.font = font('display', size, 900); a.fillStyle = rgba('gold', 1);
                    a.fillText(display(title, isLatin(title)), cx + 28, cy + 64 + size);
                    hud.rule(a, cx + 28, cy + 84 + size, cx + 28 + (cw - 56) * kk, rgba('gold', 0.6));
                    if (f.track.artist) { a.font = font('serif', 22, 400, 'italic'); a.fillStyle = rgba('pink', 0.9); a.fillText(f.track.artist, cx + 28, cy + 118 + size); }
                    hud.label(a, `RUNTIME ${hud.timecode(f.duration)}  ·  LINES ${f.lines?.length ?? '--'}  ·  VCP-MV`, cx + 28, cy + ch - 20, { size: 10, colour: rgba('bone', 0.45) });
                }
                a.restore();
                hud.label(a, hud.timecode(t), W - 60, 74, { size: 13, align: 'right', colour: rgba('bone', 0.45) });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 2.0 });
                const toEnd = f.duration - t;
                return { bloom: 0.55, halation: 0.12, vignette: 0.65, grain: 0.4, fade: Math.max(dark, f.entry.kind === 'outro' ? 1 - clamp(toEnd / 3) : 0) };
            }
        };
    });

    /* ───────────── 莫比乌斯环 mobius（线框莫比乌斯带 + 沿带跑的光点和标签，粉色斜体关键词 / 大字） ───────────── */

    P.register('mobius', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(32, 16 / 9, 0.1, 100);
        const R0 = 2.2, HW = 0.36, NU = 200, NV = 9;
        const at = (u, v, o = new T.Vector3()) => o.set((R0 + v * Math.cos(u / 2)) * Math.cos(u), v * Math.sin(u / 2), (R0 + v * Math.cos(u / 2)) * Math.sin(u));
        const verts = [];
        const p0 = new T.Vector3(), p1 = new T.Vector3();
        for (let j = 0; j < NV; j += 1) {
            const v = -HW + 2 * HW * j / (NV - 1);
            for (let i = 0; i < NU; i += 1) {
                at(i / NU * Math.PI * 2, v, p0); at((i + 1) / NU * Math.PI * 2, v, p1);
                verts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
            }
        }
        for (let i = 0; i < NU; i += 3) {
            at(i / NU * Math.PI * 2, -HW, p0); at(i / NU * Math.PI * 2, HW, p1);
            verts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.BufferAttribute(new Float32Array(verts), 3));
        const mat = new T.ShaderMaterial({
            transparent: true, depthWrite: false, blending: T.AdditiveBlending,
            uniforms: { uCol: { value: new T.Vector3(...linear('#d8d4e0')) } },
            vertexShader: 'varying float vD; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
            fragmentShader: 'uniform vec3 uCol; varying float vD; void main() { gl_FragColor = vec4(uCol * (0.32 * exp(-(vD - 8.0) * 0.2)), 1.0); }'
        });
        const mesh = new T.LineSegments(geo, mat);
        scene.add(mesh);
        [geo, mat].forEach(eng.track);
        const bg = new eng.Pass('void main() { vec2 d = vUv - 0.5; gl_FragColor = vec4(vec3(0.012, 0.011, 0.016) * (1.0 - dot(d, d)), 1.0); }', {});
        const NODES = [['pink', 'RETURN TO ORIGIN', '回到原点'], ['cyan', 'NOVA OF MEMORY', '记忆中的星'], ['bone', 'RETURN TO THE PAST', '回到过去'], ['gold', 'BOUND BY FATE', '被命运系住'], ['pink', 'ORBIT OF LOVE', '爱的轨道']];
        const tmp = new T.Vector3();
        const proj = (v3, W, H) => { tmp.copy(v3).applyMatrix4(mesh.matrixWorld).project(camera); return [(tmp.x * 0.5 + 0.5) * W, (-tmp.y * 0.5 + 0.5) * H, tmp.z]; };
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const v = f.entry.variant;
                bg.set({}).render(out);
                camera.aspect = W / H; camera.updateProjectionMatrix();
                camera.position.set(0, 2.1, 9.6);
                camera.lookAt(0, -0.2, 0);
                mesh.rotation.set(0.12, t * 0.1 + v, -0.1); mesh.scale.set(1.3, 1, 1.0);
                mesh.position.set(0, v === 2 ? 0.45 : (v === 1 ? -0.55 : -0.7), 0);
                mesh.updateMatrixWorld();
                eng.render3d(scene, camera, out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                // 沿带中线跑的光点：粉色带尾巴，再加几个带标签的节点
                const run = (t * 0.35) % (Math.PI * 4);
                b.lineWidth = 2;
                for (let i = 0; i < 40; i += 1) {
                    const u0 = run - i * 0.03, u1 = run - (i + 1) * 0.03;
                    const [x0, y0] = proj(at(u0, 0, p0), W, H), [x1, y1] = proj(at(u1, 0, p1), W, H);
                    b.strokeStyle = rgba('pink', 0.9 * (1 - i / 40)); b.beginPath(); b.moveTo(x0, y0); b.lineTo(x1, y1); b.stroke();
                }
                const [hx, hy] = proj(at(run, 0, p0), W, H);
                const g = b.createRadialGradient(hx, hy, 0, hx, hy, 16); g.addColorStop(0, rgba('bone', 1)); g.addColorStop(0.35, rgba('pink', 0.9)); g.addColorStop(1, rgba('pink', 0));
                b.fillStyle = g; b.beginPath(); b.arc(hx, hy, 16, 0, Math.PI * 2); b.fill();
                const show = prog(lt, 0.3, 1.5);
                NODES.forEach(([c, en, zh], i) => {
                    const u = i / NODES.length * Math.PI * 2 + 0.4;
                    const [x, y, z] = proj(at(u, (i % 2 ? 1 : -1) * HW, p0), W, H);
                    if (z > 1) return;
                    a.save(); a.globalAlpha = show;
                    a.strokeStyle = rgba(c, 0.9); a.lineWidth = 1.5; a.beginPath(); a.arc(x, y, 6, 0, Math.PI * 2); a.stroke();
                    a.fillStyle = rgba(c, 0.9); a.beginPath(); a.arc(x, y, 2.2, 0, Math.PI * 2); a.fill();
                    const lx = x + (x > W / 2 ? 18 : -18), al = x > W / 2 ? 'left' : 'right';
                    hud.label(a, `[0${i + 1}] ${en}`, lx, y - 6, { size: 9, align: al, colour: rgba(c, 0.85) });
                    a.font = font('sans', 11, 500); a.fillStyle = rgba('bone', 0.6); a.textAlign = al; a.fillText(zh, lx, y + 9); a.textAlign = 'left';
                    a.restore();
                });
                const line = f.line;
                if (line) {
                    const k = lineIn(f, line);
                    const upper = isLatin(line.fullText);
                    const words = wordsOf(line);
                    let key = keyWord(line); if (key < 0) key = words.length - 1;
                    if (!upper) key = P.util.cjkTail(words);
                    const pre = words.slice(0, key).map(w => w.text).join('').trim();
                    const big = words.slice(key);
                    a.save(); a.globalAlpha = k;
                    if (v === 0) {
                        // 小号大写字 + 粉色衬线斜体关键词，居中在环的上方
                        a.textAlign = 'center';
                        a.font = font('mono', 12, 700); a.fillStyle = rgba('bone', 0.85);
                        if (pre) a.fillText(fitStr(a, display(pre, true), W * 0.5), W / 2, H * 0.15);
                        const kt = big.map(w => w.text).join('').trim();
                        const size = fit(a, kt, 'serif', 400, W * 0.56, H * 0.12, 28, 'italic');
                        a.font = font('serif', size, 400, 'italic');
                        const on = prog(t, big[0]?.start - 0.05, big[0]?.start + 0.3);
                        a.fillStyle = rgba('pink', 0.45 + 0.55 * on); a.fillText(kt, W / 2, H * 0.15 + size * 1.02);
                        b.font = a.font; b.textAlign = 'center'; b.fillStyle = rgba('pink', 0.35 * on); b.fillText(kt, W / 2, H * 0.15 + size * 1.02); b.textAlign = 'left';
                        a.textAlign = 'left';
                    } else {
                        // 粗黑大字：变体 1 在环上方，变体 2 在环下方
                        const text = big.map(w => display(w.text, upper)).join('');
                        const size = fit(a, text, 'display', 900, W * 0.6, H * 0.1, 30);
                        a.font = font('display', size, 900);
                        const tw = a.measureText(text).width;
                        const y = v === 1 ? H * 0.2 : H * 0.84;
                        if (pre) { a.font = font('mono', 11, 700); a.fillStyle = rgba('bone', 0.7); a.textAlign = 'center'; a.fillText(fitStr(a, display(pre, true), W * 0.5), W / 2, y - size - 6); a.textAlign = 'left'; }
                        P.util.typeWords(a, big, t, W / 2 - tw / 2, y, { size, fill: rgba('bone', 1), outline: rgba('bone', 0.45), upper });
                    }
                    a.restore();
                }
                hud.label(a, 'TOPOLOGY: MÖBIUS BAND (1 SURFACE, 1 BOUNDARY)', W * 0.035, H * 0.27, { size: 9, colour: rgba('bone', 0.45) });
                hud.label(a, 'CAUSAL EQUATION: PAST = FUTURE  //  NOVA (PINK) & VOYAGER (CYAN) ON ONE SURFACE', W * 0.035, H * 0.27 + 14, { size: 9, colour: rgba('cyan', 0.6) });
                P.util.plateFrame(a, f, W, H, { tag: 'MÖBIUS CAUSAL LOOP', accent: 'pink' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.5 });
                return { bloom: 0.5, halation: 0.03, vignette: 0.55, threshold: 0.95, ca: 0.15 };
            }
        };
    });

    /* ───────────── 奔跑 runway（斜着的绳纹带，Nova 在上面奔跑，歌词沿带子弯着写） ───────────── */

    P.register('runway', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(35, 16 / 9, 0.1, 100);
        const curve = new T.CatmullRomCurve3(Array.from({ length: 27 }, (_, i) => { const x = -6.5 + i * 0.5; return new T.Vector3(x, -0.5 + x * 0.2 + Math.sin(x * 1.7) * 0.16, Math.cos(x * 1.3) * 0.35); }));
        const geo = new T.TubeGeometry(curve, 400, 0.085, 12, false);
        const mat = new T.ShaderMaterial({ uniforms: { uPink: { value: new T.Vector3(...linear('#ff5a9b')) }, uT: { value: 0 }, uPulse: { value: 0 } }, vertexShader: ROPE_VS, fragmentShader: ROPE_FS.replace('vUv.x * 1100.0', 'vUv.x * 2400.0'), extensions: { derivatives: true } });
        const tube = new T.Mesh(geo, mat);
        scene.add(tube);
        [geo, mat].forEach(eng.track);
        const bg = new eng.Pass('void main() { vec2 d = vUv - vec2(0.5, 0.4); gl_FragColor = vec4(vec3(0.008, 0.006, 0.012) + vec3(0.022, 0.006, 0.016) * exp(-dot(d, d) * 6.0), 1.0); }', {});
        const tmp = new T.Vector3();
        const proj = (v3, W, H) => { tmp.copy(v3).project(camera); return [(tmp.x * 0.5 + 0.5) * W, (-tmp.y * 0.5 + 0.5) * H]; };
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                bg.set({}).render(out);
                camera.aspect = W / H; camera.updateProjectionMatrix();
                camera.position.set(0.6 + Math.sin(t * 0.1) * 0.3, 0.6, 8.5);
                camera.lookAt(0.3, -0.3, 0);
                mat.uniforms.uT.value = t * 3; mat.uniforms.uPulse.value = f.audio.impact;
                eng.render3d(scene, camera, out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                // 带子中线投到屏幕上
                const pts = [];
                for (let i = 0; i <= 120; i += 1) pts.push(proj(curve.getPointAt(i / 120), W, H));
                const along = (u) => {
                    const fi = clamp(u) * 120, i = Math.min(119, Math.floor(fi)), r = fi - i;
                    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
                    return { x: x0 + (x1 - x0) * r, y: y0 + (y1 - y0) * r, ang: Math.atan2(y1 - y0, x1 - x0) };
                };
                // Nova：在带子上往左跑（插画本来就朝左）
                const u = 0.66 - prog(lt, 0, Math.max(3, f.entry.end - f.entry.start)) * 0.18;
                const pos = along(u);
                const fg = ctx.art?.runFull?.ready ? P.util.figure(ctx, eng, 'runFull', 'full', P.util.FULL) : null;
                const fig = fg?.art;
                if (fig) {
                    // 霓虹线稿人：深色剪影 + 淡淡一层原色 + 白→粉的发光描线（像夜里只剩轮廓在跑）
                    const h = H * 0.34, w = h * fig.w / fig.h;
                    const bob = Math.abs(Math.sin(t * 6)) * H * 0.012;
                    const x = pos.x - w * 0.55, y = pos.y - h * 0.97 - bob;
                    if (!P.util.neonFigure(a, b, eng, fg, x, y, w, h)) {
                        P.util.drawCel(a, b, fig, x, y, w, h, { glow: 0.7, tint: '#ff9cc8' });
                    }
                }
                // 脚下一团粉光
                const g = b.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, 40); g.addColorStop(0, rgba('bone', 0.9)); g.addColorStop(0.3, rgba('pink', 0.6)); g.addColorStop(1, rgba('pink', 0));
                b.fillStyle = g; b.beginPath(); b.arc(pos.x, pos.y, 40, 0, Math.PI * 2); b.fill();
                // 歌词沿带子下方弯着排：唱到的词粉色放大，没唱的灰
                const line = f.line;
                if (line) {
                    const k = lineIn(f, line);
                    const upper = isLatin(line.fullText);
                    const words = wordsOf(line);
                    const base = Math.round(H * 0.05);
                    a.save(); a.globalAlpha = k;
                    let s0 = 0.02; while (s0 < 0.5 && along(s0).x < W * 0.07) s0 += 0.005;
                    words.forEach((w) => {
                        const on = sungNow(w, t);
                        const size = base * (1 + on * 0.35);
                        a.font = font('serif', size, 700);
                        for (const gch of E.graphemes(w.text)) {
                            const cw = a.measureText(gch).width;
                            const p = along(s0);
                            const nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
                            a.save(); a.translate(p.x + nx * H * 0.07, p.y + ny * H * 0.07); a.rotate(p.ang);
                            a.fillStyle = on > 0 ? rgba('pink', 0.5 + 0.5 * on) : rgba('bone', 0.35);
                            a.fillText(gch, 0, 0); a.restore();
                            s0 += cw / Math.max(1, Math.hypot(pts[120][0] - pts[0][0], pts[120][1] - pts[0][1])) * 1.02;
                        }
                    });
                    a.restore();
                    void upper;
                }
                P.util.plateFrame(a, f, W, H, { tag: 'LAST SPRINT  //  RIBBON ROAD', accent: 'pink' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.4 });
                return { bloom: 0.5, halation: 0.03, vignette: 0.6, threshold: 1.0, ca: 0.2 + f.audio.impact };
            }
        };
    });
    const sungNow = (w, t) => clamp((t - w.start + 0.05) / 0.2);


    /* ───────────── 信纸 letter（一张志愿单从夜空飘落到木桌上，片尾前的一镜） ───────────── */

    P.register('letter', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(34, 16 / 9, 0.1, 100);
        const sky = new eng.Pass(`
uniform float uT;
void main() {
    vec2 px = fragPx();
    vec3 col = mix(vec3(0.006, 0.006, 0.014), vec3(0.02, 0.012, 0.02), vUv.y * -1.0 + 1.0);
    vec2 c = floor(px / 3.0);
    float h = hash12(c);
    col += vec3(0.8, 0.85, 1.0) * step(0.9965, h) * (0.5 + 0.5 * sin(uT * 2.0 + h * 40.0));
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 } });
        // 桌面：橙褐木纹，近处亮远处暗
        const deskMat = new T.ShaderMaterial({
            uniforms: { uT: { value: 0 } },
            vertexShader: 'varying vec2 vP; varying float vD; void main() { vP = position.xy; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
            fragmentShader: `
uniform float uT; varying vec2 vP; varying float vD;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
void main() {
    vec2 p = vP;
    float warp = n2(p * vec2(0.4, 1.2)) * 2.0 + n2(p * vec2(1.5, 4.0)) * 0.5;
    float g = sin(p.y * 9.0 + warp * 5.0) * 0.5 + 0.5;
    float fine = n2(vec2(p.x * 0.6, p.y * 60.0 + warp * 8.0));
    vec3 a = vec3(0.30, 0.075, 0.02), b = vec3(0.55, 0.17, 0.05);
    vec3 col = mix(a, b, g * 0.7 + fine * 0.3);
    col *= 0.75 + 0.35 * n2(p * 0.3);
    float sheen = pow(max(0.0, 1.0 - abs(p.x * 0.12 - 0.15) - abs(p.y + 1.0) * 0.15), 4.0);
    col += vec3(0.25, 0.1, 0.04) * sheen;
    col *= exp(-max(0.0, vD - 5.0) * 0.18);
    gl_FragColor = vec4(col, 1.0);
}`
        });
        const desk = new T.Mesh(new T.PlaneGeometry(40, 30, 1, 1), deskMat);
        desk.rotation.x = -Math.PI / 2;
        scene.add(desk);
        // 信纸：Canvas 贴图，顶点着色器里做一点卷边
        const CW = 600, CH = 840;
        const canvas = document.createElement('canvas'); canvas.width = CW; canvas.height = CH;
        const tex = new T.CanvasTexture(canvas); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
        const paperMat = new T.ShaderMaterial({
            transparent: true, side: T.DoubleSide,
            uniforms: { uMap: { value: tex }, uCurl: { value: 0 }, uLight: { value: 1 } },
            vertexShader: 'uniform float uCurl; varying vec2 vUv; varying float vS; void main() { vUv = uv; vec3 p = position; float c = uCurl * (pow(abs(p.x) / 1.5, 2.0) * 0.35 + (sin(p.y * 1.3) + 1.0) * 0.06); p.z += c; vS = c; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
            fragmentShader: 'uniform sampler2D uMap; uniform float uLight; varying vec2 vUv; varying float vS; void main() { vec4 c = texture2D(uMap, vUv); c.rgb *= uLight * (0.92 + vS * 0.4); gl_FragColor = c; }'
        });
        const paper = new T.Mesh(new T.PlaneGeometry(3, 4.2, 24, 24), paperMat);
        scene.add(paper);
        // 纸下的影子
        const shadowMat = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
        const shadow = new T.Mesh(new T.PlaneGeometry(3.3, 4.5), shadowMat);
        shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.005;
        scene.add(shadow);
        [desk.geometry, deskMat, paper.geometry, paperMat, tex, shadow.geometry, shadowMat].forEach(eng.track);
        const R = P.util.rng(31);
        const PETALS = Array.from({ length: 26 }, () => ({ x: R(), y: R(), s: 2 + R() * 4, v: 0.02 + R() * 0.05, ph: R() * 6 }));
        let drawn = '';
        const paint = (title, big, chibi) => {
            const key = `${title}|${big}|${chibi ? 1 : 0}`;
            if (key === drawn) return;
            drawn = key;
            const c = canvas.getContext('2d');
            c.clearRect(0, 0, CW, CH);
            c.fillStyle = '#fbeef0'; c.fillRect(0, 0, CW, CH);
            // 纸纹
            for (let i = 0; i < 1400; i += 1) { c.fillStyle = `rgba(200,150,160,${0.03 + R() * 0.04})`; c.fillRect(R() * CW, R() * CH, 1.5, 1.5); }
            // 粉色描边框
            c.strokeStyle = '#ef9ab4'; c.lineWidth = 6; c.strokeRect(36, 120, CW - 72, CH - 200);
            c.strokeStyle = 'rgba(239,154,180,0.5)'; c.lineWidth = 2; c.strokeRect(48, 132, CW - 96, CH - 224);
            // 顶上的缎带标题
            c.fillStyle = '#f7b3c6'; c.beginPath(); c.moveTo(70, 46); c.lineTo(CW - 70, 46); c.lineTo(CW - 90, 76); c.lineTo(CW - 70, 106); c.lineTo(70, 106); c.lineTo(90, 76); c.closePath(); c.fill();
            c.fillStyle = '#c23a62'; c.font = font('serif', 30, 600); c.textAlign = 'center';
            c.fillText(fitStr(c, `${title}  ·  星途志愿单`, CW - 200), CW / 2, 87);
            // 横线
            c.strokeStyle = 'rgba(214,120,150,0.35)'; c.lineWidth = 1.5;
            for (let y = 420; y < CH - 120; y += 44) { c.beginPath(); c.moveTo(80, y); c.lineTo(CW - 80, y); c.stroke(); }
            // 手写大字 + 下划线 + 小星
            c.save(); c.translate(CW / 2, 300); c.rotate(-0.06);
            let sz = 92; c.font = font('display', sz, 700);
            while (c.measureText(big).width > CW - 150 && sz > 40) { sz -= 4; c.font = font('display', sz, 700); }
            c.fillStyle = '#e0457a'; c.fillText(big, 0, 0);
            c.strokeStyle = '#e0457a'; c.lineWidth = 5; c.lineCap = 'round';
            const bw = Math.min(CW - 150, c.measureText(big).width);
            c.beginPath(); c.moveTo(-bw / 2, sz * 0.32); c.quadraticCurveTo(0, sz * 0.42, bw / 2, sz * 0.26); c.stroke();
            c.beginPath(); c.moveTo(-bw / 2 + 10, sz * 0.48); c.quadraticCurveTo(0, sz * 0.56, bw / 2 - 30, sz * 0.44); c.stroke();
            c.restore();
            // 角落花簇
            const bloom = (x, y, n) => { for (let i = 0; i < n; i += 1) { const r = 8 + R() * 14, px = x + (R() - 0.5) * 120, py = y + (R() - 0.5) * 80; c.fillStyle = `rgba(${240 + R() * 15},${150 + R() * 50},${175 + R() * 40},0.8)`; for (let k = 0; k < 5; k += 1) { const an = k / 5 * Math.PI * 2; c.beginPath(); c.ellipse(px + Math.cos(an) * r * 0.6, py + Math.sin(an) * r * 0.6, r * 0.5, r * 0.32, an, 0, Math.PI * 2); c.fill(); } c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(px, py, r * 0.18, 0, Math.PI * 2); c.fill(); } };
            bloom(90, 150, 9); bloom(CW - 100, CH - 110, 8); bloom(80, CH - 120, 6);
            // 红色火漆
            c.fillStyle = '#d9324f'; c.beginPath(); c.arc(CW - 110, CH - 150, 34, 0, Math.PI * 2); c.fill();
            c.fillStyle = '#f6c24a'; c.font = font('serif', 34, 700); c.fillText('★', CW - 110, CH - 138);
            // 左下 Q 版 Nova
            if (chibi) c.drawImage(chibi, 70, CH - 260, 170, 170);
            c.textAlign = 'left';
            tex.needsUpdate = true;
        };
        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const dur = Math.max(4, f.entry.end - f.entry.start);
                const title = String(f.track.title || 'NOVA').replace(/\.[a-z0-9]{2,4}$/i, '');
                const line = f.line;
                const big = line ? (line.fullText || '').slice(0, 10) : (title || '一路顺风');
                const chibi = ctx.chibi?.('happy');
                paint(String(title).slice(0, 14), big, chibi?.ready ? chibi.img : null);
                // 前 2.6 秒从上方飘落，之后静止，镜头慢慢推近
                const fall = prog(lt, 0, 2.6, ease.outCubic);
                const push = prog(lt, 2.6, dur, ease.inOutSine);
                // 开头镜头先平视：上半是夜空，信纸从星空里飘下来；随后镜头低头看向桌面
                const tilt = 1 - prog(lt, 0.5, 3.0, ease.inOutCubic);
                if (tilt > 0) sky.set({ uT: t }).render(out);
                camera.aspect = W / H; camera.updateProjectionMatrix();
                camera.position.set(-0.6 + push * 0.5, 6.2 - push * 1.6 - tilt * 4.6, 5.2 - push * 1.4 + tilt * 3.0);
                camera.lookAt(0.3, tilt * 2.6, 0.2 - tilt * 6);
                paper.rotation.set(-Math.PI / 2 + (1 - fall) * 1.1, Math.sin(lt * 2.2) * (1 - fall) * 0.5, -0.35 + (1 - fall) * 0.9 + push * 0.2);
                paper.position.set(0.6 + (1 - fall) * 1.5, 0.04 + (1 - fall) * 4.5, 0.2 - (1 - fall) * 2);
                paperMat.uniforms.uCurl.value = 0.3 + (1 - fall) * 1.2 + Math.sin(t * 1.3) * 0.04;
                shadow.position.set(paper.position.x + 0.12, 0.004, paper.position.z + 0.12);
                shadow.rotation.z = paper.rotation.z;
                shadowMat.opacity = 0.35 * fall;
                deskMat.uniforms.uT.value = t;
                eng.render3d(scene, camera, out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                // 飘着的粉色光点
                PETALS.forEach((q) => {
                    const x = ((q.x + Math.sin(t * 0.3 + q.ph) * 0.02) % 1) * W, y = ((q.y + t * q.v) % 1) * H;
                    const g = b.createRadialGradient(x, y, 0, x, y, q.s * 3); g.addColorStop(0, 'rgba(255,190,210,0.8)'); g.addColorStop(1, 'rgba(255,120,170,0)');
                    b.fillStyle = g; b.beginPath(); b.arc(x, y, q.s * 3, 0, Math.PI * 2); b.fill();
                });
                // 左上衬线字
                const k = prog(lt, 1.2, 2.4);
                a.save(); a.globalAlpha = k * (1 - prog(lt, dur - 1.2, dur));
                a.font = font('serif', Math.round(H * 0.04), 400, 'italic'); a.fillStyle = rgba('bone', 0.92);
                a.fillText('Bon voyage.', W * 0.06, H * 0.26);
                a.fillStyle = rgba('pink', 0.95);
                const sub = line ? (translationOf(line) || 'Until the snow returns.') : 'Until the snow returns.';
                a.fillText(fitStr(a, sub, W * 0.42), W * 0.06, H * 0.31);
                a.font = font('sans', 13, 500); a.fillStyle = rgba('bone', 0.6);
                a.fillText(`${title}  ·  星途志愿单`, W * 0.06, H * 0.35);
                a.restore();
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.2 });
                return { bloom: 0.25, halation: 0.05, vignette: 0.75, threshold: 1.0, grain: 0.06, ca: 0.08 };
            }
        };
    });

    void lerp; void P;
})(window);
