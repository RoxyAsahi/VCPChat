/*
 * 映画（mv）舞台的分镜库（二）：3D 水晶、线框隧道、尾声雪夜。
 * 约定同 mv-plates.js。
 */
(function (global) {
    'use strict';

    const E = global.MusicStageMvEngine;
    const P = global.MusicStageMvPlates;
    const { clamp, lerp, ease, prog, rgba, font, hud, wordsOf, fit, isLatin, linear } = E;
    const { drawLine, keyWord, lineIn, translationOf, display, fitStr, neon, solid, FULL } = P.util;

    /* ───────────── 3D 水晶 crystal ───────────── */

    P.register('crystal', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(32, 16 / 9, 0.1, 100);
        // 水晶：二十面体，平面法线
        const gem = new T.IcosahedronGeometry(1.15, 0).toNonIndexed();
        gem.computeVertexNormals();
        const gemMat = new T.ShaderMaterial({
            uniforms: { uT: { value: 0 }, uPink: { value: new T.Vector3(...linear('#ff5a9b')) }, uCyan: { value: new T.Vector3(...linear('#41e2ff')) }, uPulse: { value: 0 } },
            vertexShader: `
varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
}`,
            fragmentShader: `
uniform float uT; uniform vec3 uPink; uniform vec3 uCyan; uniform float uPulse;
varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main() {
    vec3 n = normalize(vN);
    float fr = pow(1.0 - max(dot(n, vV), 0.0), 2.5);
    vec3 L1 = normalize(vec3(-0.6, 0.8, 0.5)), L2 = normalize(vec3(0.7, -0.3, 0.6));
    float d1 = max(dot(n, L1), 0.0), d2 = max(dot(n, L2), 0.0);
    // 每个面一个偏色（彩虹膜）
    float h = fract(dot(n, vec3(12.9898, 78.233, 37.719)) * 0.1 + uT * 0.05);
    vec3 film = 0.5 + 0.5 * cos(6.2831 * (h + vec3(0.0, 0.33, 0.67)));
    vec3 base = mix(vec3(0.09, 0.05, 0.08), uPink * 0.6, d1 * 0.8) + uCyan * d2 * 0.35;
    vec3 col = base + film * 0.15 + fr * mix(uPink, vec3(1.0), 0.4) * (1.6 + uPulse);
    float spec = pow(max(dot(reflect(-L1, n), vV), 0.0), 40.0);
    col += vec3(1.0, 0.95, 0.98) * spec * 3.0;
    gl_FragColor = vec4(col, 1.0);
}`
        });
        const gemMesh = new T.Mesh(gem, gemMat);
        scene.add(gemMesh);
        // 缎带：扭转的扁环
        const SEG = 360;
        const ribbonGeo = new T.BufferGeometry();
        const pos = new Float32Array((SEG + 1) * 2 * 3);
        const uvs = new Float32Array((SEG + 1) * 2 * 2);
        const idx = [];
        for (let i = 0; i <= SEG; i += 1) {
            const a = i / SEG * Math.PI * 2;
            const R = 2.05 + 0.12 * Math.sin(a * 3);
            const tw = a * 1.5;
            const nx = Math.cos(a), nz = Math.sin(a);
            const off = 0.28;
            for (let s = 0; s < 2; s += 1) {
                const o = (s ? 1 : -1) * off;
                const k = (i * 2 + s);
                pos[k * 3] = nx * (R + o * Math.cos(tw));
                pos[k * 3 + 1] = o * Math.sin(tw) + 0.25 * Math.sin(a * 2);
                pos[k * 3 + 2] = nz * (R + o * Math.cos(tw));
                uvs[k * 2] = i / SEG; uvs[k * 2 + 1] = s;
            }
            if (i < SEG) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        }
        ribbonGeo.setAttribute('position', new T.BufferAttribute(pos, 3));
        ribbonGeo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
        ribbonGeo.setIndex(idx);
        const ribbonMat = new T.ShaderMaterial({
            side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
            uniforms: { uT: { value: 0 }, uCol: { value: new T.Vector3(...linear('#ff8fb8')) } },
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: `
uniform float uT; uniform vec3 uCol; varying vec2 vUv;
void main() {
    float stripes = 0.5 + 0.5 * sin((vUv.x * 900.0 + vUv.y * 6.0) - uT * 6.0);
    stripes = smoothstep(0.3, 0.9, stripes);
    float edge = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    float edgeLine = 1.0 - smoothstep(0.0, 0.05, min(vUv.y, 1.0 - vUv.y));
    vec3 col = uCol * (0.25 + 0.75 * stripes) * edge * 0.55 + vec3(1.0, 0.8, 0.9) * edgeLine * 0.9;
    gl_FragColor = vec4(col, 1.0);
}`
        });
        const ribbon = new T.Mesh(ribbonGeo, ribbonMat);
        scene.add(ribbon);
        [gem, gemMat, ribbonGeo, ribbonMat].forEach(eng.track);
        const bg = new eng.Pass(`
uniform float uT; uniform vec3 uA; uniform vec3 uB;
void main() {
    vec2 px = fragPx();
    vec3 col = mix(uA, uB, vUv.y);
    vec2 c = uRes / uScale * vec2(0.62, 0.5);
    float r = length(px - c);
    col += vec3(0.08, 0.02, 0.05) * exp(-r * r / 250000.0);
    // 远处的细线环
    float ring = abs(r - 430.0 - 8.0 * sin(uT * 0.5));
    col += vec3(0.25, 0.08, 0.15) * (1.0 - smoothstep(0.0, 1.2, ring)) * 0.5;
    gl_FragColor = vec4(col, 1.0);
}`, { uT: { value: 0 }, uA: { value: new T.Vector3() }, uB: { value: new T.Vector3() } });

        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                const impact = f.audio.impact;
                bg.set({ uT: t, uA: linear('#0a0710'), uB: linear('#16101c') }).render(out);
                camera.aspect = W / H;
                // 让水晶在画面右边 62% 处
                camera.setViewOffset(W, H, -W * 0.12, 0, W, H);
                camera.updateProjectionMatrix();
                const orbit = t * 0.12 + f.entry.variant * 1.3;
                camera.position.set(Math.sin(orbit) * 7.2, 1.1 + Math.sin(t * 0.2) * 0.4, Math.cos(orbit) * 7.2);
                camera.lookAt(0, 0, 0);
                const spin = t * 0.45 + impact * 0.3;
                gemMesh.rotation.set(spin * 0.6, spin, spin * 0.3);
                const enter = prog(lt, 0, 0.9, ease.outBack);
                gemMesh.scale.setScalar(0.4 + 0.6 * enter + impact * 0.08);
                ribbon.rotation.set(0.45 + Math.sin(t * 0.3) * 0.12, t * 0.35, 0.25);
                ribbon.scale.setScalar(0.9 + 0.1 * enter);
                gemMat.uniforms.uT.value = t;
                gemMat.uniforms.uPulse.value = impact * 2;
                ribbonMat.uniforms.uT.value = t;
                eng.render3d(scene, camera, out);
                camera.clearViewOffset();
                // 文字：左下大字，前半骨白、后半粉
                const [la] = eng.layers;
                const a = la.clear();
                const line = f.line;
                if (line) {
                    const k = lineIn(f, line);
                    const upper = isLatin(line.fullText);
                    const maxW = W * 0.5;
                    const words = wordsOf(line);
                    const half = Math.ceil(words.length / 2);
                    const l1 = words.slice(0, half).map(w => w.text).join('').trim();
                    const l2 = words.slice(half).map(w => w.text).join('').trim();
                    const s1 = fit(a, display(l1, upper), 'sans', 900, maxW, 110, 30);
                    const s2 = fit(a, display(l2, upper), 'sans', 900, maxW, 110, 30);
                    const size = Math.min(s1, s2 || s1);
                    const x = W * 0.07, y = H * 0.56;
                    a.save();
                    a.globalAlpha = k;
                    const ghostWords = words.map(w => ({ ...w }));
                    void ghostWords;
                    drawPart(a, words.slice(0, half), t, x, y, size, upper, 'bone');
                    drawPart(a, words.slice(half), t, x, y + size * 1.02, size, upper, 'pink');
                    const tr = translationOf(line);
                    if (tr) { a.font = font('sans', 22, 500); a.fillStyle = rgba('bone', 0.55); a.fillText(fitStr(a, tr, maxW), x + 4, y + size * 1.02 + 44); }
                    a.restore();
                }
                hud.cropMarks(a, W, H, { colour: rgba('pink', 0.35) });
                hud.label(a, 'SPECIMEN  /  CRYSTAL', 60, 74, { size: 13, colour: rgba('pink', 0.8) });
                hud.label(a, hud.timecode(t), W - 60, 74, { size: 13, align: 'right', colour: rgba('bone', 0.5) });
                hud.ticks(a, W * 0.07, H - 60, W * 0.07 + 300, 30, 5, rgba('bone', 0.25));
                eng.comp(la.upload(), out);
                return { bloom: 0.8, halation: 0.2, ca: 0.3 + impact * 1.2, vignette: 0.6, threshold: 0.7 };
            }
        };
    });

    const drawPart = (a, words, t, x, y, size, upper, colour) => {
        a.font = font('sans', size, 900);
        let px = x;
        words.forEach((w) => {
            const s = display(w.text, upper);
            const k = prog(t, w.start - 0.1, w.start + 0.15);
            a.fillStyle = rgba(colour, 0.18 + 0.82 * k);
            a.fillText(s, px, y + (1 - k) * 12);
            px += a.measureText(s).width;
        });
    };

    /* ───────────── 线框隧道 tunnel ───────────── */

    P.register('tunnel', (ctx) => {
        const { eng } = ctx;
        const T = eng.T;
        const scene = new T.Scene();
        const camera = new T.PerspectiveCamera(60, 16 / 9, 0.05, 200);
        // 喇叭口曲面：r(z) = 0.6 + 9 / (z + 1.2)，沿 z 往里收
        const RINGS = 90, SPOKES = 64, DEPTH = 60;
        const verts = [];
        const rAt = z => 0.6 + 9 / (z + 1.2);
        for (let i = 0; i < RINGS; i += 1) {
            const z = i / RINGS * DEPTH;
            for (let j = 0; j < SPOKES; j += 1) {
                const a0 = j / SPOKES * Math.PI * 2, a1 = (j + 1) / SPOKES * Math.PI * 2;
                const r = rAt(z);
                verts.push(Math.cos(a0) * r, Math.sin(a0) * r, -z, Math.cos(a1) * r, Math.sin(a1) * r, -z);
            }
        }
        for (let j = 0; j < SPOKES; j += 1) {
            const a = j / SPOKES * Math.PI * 2;
            for (let i = 0; i < RINGS - 1; i += 1) {
                const z0 = i / RINGS * DEPTH, z1 = (i + 1) / RINGS * DEPTH;
                verts.push(Math.cos(a) * rAt(z0), Math.sin(a) * rAt(z0), -z0, Math.cos(a) * rAt(z1), Math.sin(a) * rAt(z1), -z1);
            }
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.BufferAttribute(new Float32Array(verts), 3));
        const mat = new T.ShaderMaterial({
            transparent: true, depthWrite: false, blending: T.AdditiveBlending,
            uniforms: { uT: { value: 0 }, uA: { value: new T.Vector3(...linear('#ff5a9b')) }, uB: { value: new T.Vector3(...linear('#efe8dc')) }, uScroll: { value: 0 }, uPulse: { value: 0 } },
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
    float band = smoothstep(0.92, 1.0, vRing);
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
                const sway = 0.35 + 0.15 * v;
                camera.position.set(Math.sin(t * 0.21) * sway, 3.2 + Math.cos(t * 0.17) * sway * 0.6, 4.5);
                camera.lookAt(0, 0.4, -12);
                camera.rotation.z += Math.sin(t * 0.13) * 0.08 + (v === 2 ? 0.3 : 0);
                lines.rotation.z = t * 0.06;
                mat.uniforms.uScroll.value = t * 1.6;
                mat.uniforms.uPulse.value = impact;
                eng.render3d(scene, camera, out);
                const [la] = eng.layers;
                const a = la.clear();
                const line = f.line;
                const k = prog(lt, 0.2, 1.0);
                a.save();
                a.globalAlpha = k;
                if (line) {
                    const upper = isLatin(line.fullText);
                    a.textAlign = 'center';
                    a.font = font('mono', 14, 500);
                    a.fillStyle = rgba('bone', 0.55);
                    a.fillText(`${String(f.entry.kind).toUpperCase()}  ·  ${hud.timecode(t)}`, W / 2, H * 0.18);
                    const size = fit(a, line.fullText, 'serif', 400, W * 0.72, 78, 26, 'italic');
                    drawLine(a, line, t, W / 2, H * 0.3, { size, family: 'serif', weight: 400, style: 'italic', align: 'center', on: rgba('pink', 1), off: rgba('pink', 0.2), upper: false, key: null });
                    const tr = translationOf(line);
                    if (tr) { a.font = font('sans', 20, 500); a.fillStyle = rgba('bone', 0.5); a.fillText(fitStr(a, display(tr, upper && false), W * 0.6), W / 2, H * 0.3 + 46); }
                } else {
                    a.textAlign = 'center';
                    a.font = font('mono', 14, 500);
                    a.fillStyle = rgba('bone', 0.5);
                    a.fillText(`INTERLUDE  ·  ${hud.timecode(t)}`, W / 2, H * 0.18);
                    const title = f.track.title || '';
                    const size = fit(a, title, 'serif', 400, W * 0.6, 64, 24, 'italic');
                    a.font = font('serif', size, 400, 'italic');
                    a.fillStyle = rgba('pink', 0.9);
                    a.fillText(title, W / 2, H * 0.3);
                    const remain = Math.max(0, (f.next?.startTime ?? f.entry.end) - t);
                    a.font = font('mono', 13, 500);
                    a.fillStyle = rgba('bone', 0.4);
                    a.fillText(`NEXT LINE IN ${remain.toFixed(1)} S`, W / 2, H * 0.3 + 40);
                }
                a.restore();
                hud.cropMarks(a, W, H, { colour: rgba('bone', 0.25) });
                eng.comp(la.upload(), out);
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

        return {
            render(f, out) {
                const { W, H, t, lt } = f;
                sky.set({ uT: t, uTop: linear('#0c0a1c'), uBottom: linear('#2a1626'), uWarm: linear('#ff9a4a').map(v => v * 0.6), uLight: [W * 0.62, H * 0.85], uSnow: 1 }).render(out);
                const [la, lb] = eng.layers;
                const a = la.clear();
                const b = lb.clear();
                // Nova 全身剪影 + 暖色轮廓光
                const rec = ctx.art?.maid;
                if (rec?.ready) {
                    const sil = solid(eng, rec, 'full', '#120c18', FULL);
                    const rim = neon(eng, rec, 'full', { ...FULL, inner: 0.25 }, [[0, '#ffd59a'], [1, '#ff8a3c']]);
                    const h = H * 0.72, w = h * sil.w / sil.h;
                    const x = W * 0.62 - w / 2, y = H - h - H * 0.04 + (1 - prog(lt, 0, 1.4)) * 20;
                    a.drawImage(sil.canvas, x, y, w, h);
                    b.globalAlpha = 0.8;
                    b.drawImage(rim.tinted, x, y, w, h);
                    b.globalAlpha = 1;
                }
                const line = f.line;
                const k = line ? lineIn(f, line) : 0;
                a.save();
                if (line) {
                    a.globalAlpha = k;
                    const words = wordsOf(line);
                    const key = keyWord(line);
                    const upper = isLatin(line.fullText);
                    const x = W * 0.08;
                    // 关键词前的小字（斜体衬线）+ 关键词（大、金）+ 后面的字
                    const pre = words.slice(0, Math.max(0, key)).map(w => w.text).join('').trim();
                    const kw = key >= 0 ? words[key].core : line.fullText;
                    const post = key >= 0 ? words.slice(key + 1).map(w => w.text).join('').trim() : '';
                    if (pre) { a.font = font('serif', 40, 400, 'italic'); a.fillStyle = rgba('bone', 0.85); a.fillText(pre, x + 4, H * 0.34); }
                    const kwT = display(kw, upper);
                    const size = fit(a, kwT, 'sans', 900, W * 0.48, 150, 40);
                    const kk = key >= 0 ? prog(t, words[key].start - 0.1, words[key].start + 0.3, ease.outBack) : k;
                    a.save();
                    a.translate(x, H * 0.34 + size * 0.95);
                    a.scale(0.9 + 0.1 * kk, 0.9 + 0.1 * kk);
                    a.font = font('sans', size, 900);
                    const grad = a.createLinearGradient(0, -size, 0, 0);
                    grad.addColorStop(0, '#ffe2a8'); grad.addColorStop(1, '#ffab4f');
                    a.fillStyle = grad;
                    a.globalAlpha = k * (0.25 + 0.75 * kk);
                    a.fillText(kwT, 0, 0);
                    a.restore();
                    b.save(); b.globalAlpha = 0.35 * kk * k; b.font = font('sans', size, 900); b.fillStyle = rgba('gold', 1);
                    b.fillText(kwT, x, H * 0.34 + size * 0.95); b.restore();
                    if (post) {
                        a.font = font('sans', 34, 800);
                        a.fillStyle = rgba('pink', 0.9);
                        a.fillText(fitStr(a, display(post, upper), W * 0.48), x + 4, H * 0.34 + size * 0.95 + 56);
                    }
                    const tr = translationOf(line);
                    if (tr) { a.font = font('sans', 22, 500); a.fillStyle = rgba('bone', 0.55); a.fillText(fitStr(a, tr, W * 0.46), x + 4, H * 0.34 + size * 0.95 + (post ? 100 : 56)); }
                } else {
                    // 片尾：曲名、歌手
                    const kk = prog(lt, 0.5, 2.0);
                    a.globalAlpha = kk;
                    a.font = font('serif', 30, 400, 'italic');
                    a.fillStyle = rgba('bone', 0.75);
                    a.fillText('thank you for listening', W * 0.08, H * 0.4);
                    const title = f.track.title || '';
                    const size = fit(a, title, 'sans', 900, W * 0.46, 96, 30);
                    a.font = font('sans', size, 900);
                    a.fillStyle = rgba('gold', 1);
                    a.fillText(title, W * 0.08, H * 0.4 + size + 10);
                    if (f.track.artist) { a.font = font('mono', 16, 500); a.fillStyle = rgba('bone', 0.6); a.fillText(f.track.artist, W * 0.08 + 4, H * 0.4 + size + 52); }
                }
                a.restore();
                hud.label(a, hud.timecode(t), W - 60, 74, { size: 13, align: 'right', colour: rgba('bone', 0.45) });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 2.0 });
                const toEnd = f.duration - t;
                return { bloom: 0.75, halation: 0.25, vignette: 0.65, grain: 0.4, fade: f.entry.kind === 'outro' ? 1 - clamp(toEnd / 3) : 0 };
            }
        };
    });

    void lerp; void P;
})(window);
