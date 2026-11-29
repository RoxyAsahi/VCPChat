/*
 * 映画（mv）舞台的分镜库（七）：线框隧道（tunnel）。从 mv-plates-3d.js 挪出来，给那边留出余量。
 * 约定同 mv-plates.js；工具从 MusicStageMvEngine / MusicStageMvPlates.util 取。
 */
(function (global) {
    'use strict';

    const E = global.MusicStageMvEngine;
    const P = global.MusicStageMvPlates;
    if (!E || !P) return;
    const { clamp, ease, prog, rgba, font, hud, wordsOf, fit, isLatin, linear } = E;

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
            uniforms: { uT: { value: 0 }, uA: { value: new T.Vector3(...linear('#5cc4d6')) }, uB: { value: new T.Vector3(...linear('#efe8dc')) }, uScroll: { value: 0 }, uPulse: { value: 0 } },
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
    vec3 col = mix(uA * 0.4, uB, band * 0.7) * fade * (0.7 + band * (1.4 + uPulse * 2.0));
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
                // 整镜镜头慢慢往后退，吊牌跟着退向走廊深处（原版隧道那样）
                const back = prog(lt, 0.3, Math.max(3, f.entry.end - f.entry.start) * 0.75, ease.inOutSine); // 原版吊牌三秒内就退到走廊深处，之后停在远处
                camera.position.set(Math.sin(t * 0.21) * sway, -0.3 + Math.cos(t * 0.17) * sway * 0.4, 1.8 + back * 3.2);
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
                { const sk = 1.08 - back * 0.63; a.translate(W / 2, H * 0.46); a.scale(sk, sk); a.translate(-W / 2, -H * 0.46); }
                a.strokeStyle = rgba('bone', 0.35); a.lineWidth = 1;
                a.beginPath(); a.moveTo(sx + sw * 0.2, 0); a.lineTo(sx + sw * 0.2, sy); a.moveTo(sx + sw * 0.8, 0); a.lineTo(sx + sw * 0.8, sy); a.stroke();
                a.fillStyle = 'rgba(92,92,102,0.9)'; a.fillRect(sx, sy, sw, sh);
                // 玻璃感：上亮下暗的竖向渐变 + 很淡的扫描线，四角四颗铆钉
                {
                    const gg = a.createLinearGradient(0, sy, 0, sy + sh); gg.addColorStop(0, 'rgba(255,255,255,0.07)'); gg.addColorStop(0.45, 'rgba(255,255,255,0)'); gg.addColorStop(1, 'rgba(0,0,0,0.22)');
                    a.fillStyle = gg; a.fillRect(sx, sy, sw, sh);
                    a.fillStyle = 'rgba(0,0,0,0.07)'; for (let y = sy + 20; y < sy + sh; y += 4) a.fillRect(sx, y, sw, 1);
                    a.fillStyle = rgba('bone', 0.55); for (const [px, py] of [[sx + 8, sy + 26], [sx + sw - 8, sy + 26], [sx + 8, sy + sh - 8], [sx + sw - 8, sy + sh - 8]]) { a.beginPath(); a.arc(px, py, 2.2, 0, Math.PI * 2); a.fill(); }
                }
                a.strokeStyle = rgba('bone', 0.85); a.lineWidth = 3; a.strokeRect(sx, sy, sw, sh);
                a.fillStyle = rgba('pink', 0.95); a.fillRect(sx, sy, sw, 18);
                a.font = font('mono', 11, 700); a.fillStyle = '#16060c';
                a.fillText(`SECTOR ${String(f.entry.index).padStart(2, '0')}  //  ${line ? 'NOW PASSING' : 'INTERLUDE'}`, sx + 10, sy + 13);
                a.textAlign = 'right'; a.fillText('→ ' + hud.timecode(t), sx + sw - 10, sy + 13); a.textAlign = 'left';
                if (line) {
                    const upper = isLatin(line.fullText);
                    // 英文长句像原版字牌那样拆两排；按 typeWords 实际排出来的宽度量，免得出框
                    const ws = wordsOf(line);
                    const rows = upper && ws.length > 3 ? P.util.splitRows(a, line, 100, 'display', upper).filter(r => r.length) : [ws];
                    const size = P.util.rowsFit(a, rows, sw - 48, rows.length > 1 ? sh * 0.3 : sh * 0.42, 'display', upper);
                    const cy0 = sy + 18 + (sh - 18) * 0.5 + size * 0.36 - (rows.length - 1) * size * 0.52;
                    rows.forEach((r, i) => P.util.typeWords(a, r, t, W / 2, cy0 + i * size * 1.04, { size, align: 'center', fill: rgba('bone', 1), outline: 'rgba(230,226,236,0.45)', upper }));
                    // 牌子底边一条青色进度细条：这句唱到哪儿了（加在叠加层，带一点光）
                    const lp = clamp((t - line.startTime) / Math.max(0.1, line.endTime - line.startTime));
                    b.fillStyle = rgba('cyan', 0.8 * k); b.fillRect(sx + 3, sy + sh - 6, (sw - 6) * lp, 3);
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
                        const bob = Math.abs(Math.sin(t * 5.2)) * H * 0.012, rx = W * 0.14 - (1 - k) * 80, ry = H * 0.88 - h - bob;
                        // 地板上的倒影：上下翻转、压扁、很淡，跟着人一起颠
                        a.save(); a.beginPath(); a.rect(0, H * 0.88, W, H * 0.055); a.clip(); a.globalAlpha = 0.16 * k; a.translate(rx, H * 0.88 + bob * 0.5); a.scale(1, -0.32); // 只留脚下一小截，别压到左下角的字
                        a.drawImage(run.canvas, 0, -h, w, h); a.restore();
                        // 跑动残影：身后两道发光的淡影（叠加层），带一点青光
                        [[0.16, 0.3], [0.32, 0.12]].forEach(([dx, al]) => {
                            b.globalAlpha = al * k; b.drawImage(run.canvas, rx + w * dx, ry + H * 0.005, w, h);
                            if (run.tinted) { const p = run.pad * w / run.w; b.globalAlpha = al * k * 1.5; b.drawImage(run.tinted, rx + w * dx - p, ry - p, w + p * 2, h + p * 2); }
                        });
                        b.globalAlpha = 1;
                        P.util.drawCel(a, null, run, rx, ry, w, h, { glow: 0.6, tint: '#9fe8ff', alpha: k });
                    }
                }
                P.util.plateFrame(a, f, W, H, { tag: 'TRANSIT CORRIDOR', accent: 'cyan' });
                eng.comp(la.upload(), out);
                eng.comp(lb.upload(), out, { mode: 'add', gain: 1.4 });
                return { bloom: 0.7, halation: 0.15, ca: 0.25 + impact, vignette: 0.5 };
            }
        };
    });
})(window);
