/*
 * 映画（mv）：代码逐帧渲染的歌词 MV。
 *
 * 舞台自己当导演（mv-director.js）：读歌词把整首歌剪成一串镜头，每个镜头从分镜库
 * （mv-plates.js / mv-plates-3d.js）里挑一个画；画面只由歌曲时间决定（mv-engine.js）。
 * 主角是 Nova（assets/deskpet/nova 里的立绘），图没加载到时分镜照样能画。
 *
 * 专属分镜脚本：MusicStageMvScripts.register(匹配函数或曲名, { shots: [...] })，
 * 或曲目对象上带 mvScript，格式见 mv-director.js。
 */
(function (global) {
    'use strict';

    const Utils = global.MusicStageModeUtils;
    const Runtime = global.MusicStageRuntime;
    const E = global.MusicStageMvEngine;
    const D = global.MusicStageMvDirector;
    const P = global.MusicStageMvPlates;
    const { clamp, prog } = E;

    const FPS = Object.freeze({ 'energy-saving': 24, standard: 30, ultimate: 60 });
    const PIXELS = Object.freeze({ 'energy-saving': 1.0e6, standard: 2.1e6, ultimate: 3.7e6 });
    const RATIO = Object.freeze({ 'energy-saving': 1, standard: 1.5, ultimate: 2 });
    const ART = Object.freeze({
        maid: '../assets/deskpet/nova/maid/portrait.png',
        chibi: '../assets/deskpet/nova/chibi/portrait.happy.png'
    });

    // 专属分镜脚本登记处
    const scripts = [];
    const Scripts = Object.freeze({
        register(match, script) { scripts.push({ match, script }); },
        find(track) {
            if (track?.mvScript && typeof track.mvScript === 'object') return track.mvScript;
            const title = String(track?.title || '').trim().toLowerCase();
            for (const s of scripts) {
                if (typeof s.match === 'function' ? s.match(track) : String(s.match).trim().toLowerCase() === title) return s.script;
            }
            return null;
        }
    });

    const createManager = (container, services) => {
        const mode = Utils.makeModeBase('mv', '映画', container, services);
        const canvas = document.createElement('canvas');
        canvas.className = 'mv-canvas';
        const notice = document.createElement('div');
        notice.className = 'mv-notice';
        notice.hidden = true;
        mode.root.append(canvas, notice);

        const T = global.THREE;
        let eng = null;
        try { eng = T ? E.createEngine(canvas, T) : null; } catch (error) { console.error('[mv]', error); }
        if (!eng) {
            notice.hidden = false;
            notice.textContent = '这台电脑的显卡不支持 WebGL2，映画画不出来，请换一个舞台';
        }

        const still = Utils.createStillGate();
        const onset = Runtime.createAudioOnset();
        const plates = new Map();
        const art = { maid: null, chibi: null };
        const ctx = { eng, art };
        let paused = false;
        let latestFrame = null;
        let lastDraw = -Infinity;
        let lost = false;
        let timeline = null;
        let timelineKey = null;
        let timelineLines = null;
        let fontsReady = false;
        let fontLines = null;
        const stats = { draws: 0, plate: '', entries: 0, errors: 0 };

        const settings = () => {
            const tuning = mode.config.modes?.mv || {};
            return {
                showTranslation: tuning.showTranslation !== false,
                nova: tuning.nova !== false,
                bloom: clamp(tuning.bloom ?? 1, 0, 2),
                grain: clamp(tuning.grain ?? 1, 0, 2),
                audioReactivity: clamp(tuning.audioReactivity ?? 1, 0, 2),
                reducedMotion: Runtime.isReducedMotion(global.matchMedia?.('(prefers-reduced-motion: reduce)')),
                quality: mode.config.quality || 'standard'
            };
        };

        const loadArt = (on) => {
            if (!eng) return;
            for (const key of Object.keys(ART)) {
                if (!on) { art[key] = null; continue; }
                const rec = eng.image(ART[key]);
                rec.onReady = redraw;
                art[key] = rec;
            }
        };

        const resize = () => {
            if (!eng) return;
            const w = Math.max(1, mode.root.clientWidth || global.innerWidth || 1);
            const h = Math.max(1, mode.root.clientHeight || global.innerHeight || 1);
            const q = settings().quality;
            const dpr = Math.min(RATIO[q] || 1.5, global.devicePixelRatio || 1);
            const scale = Math.min(dpr, Math.sqrt((PIXELS[q] || PIXELS.standard) / (w * h)));
            const bw = Math.max(2, Math.round(w * scale)), bh = Math.max(2, Math.round(h * scale));
            if (eng.size.w !== bw || eng.size.h !== bh) { eng.resize(bw, bh, w, h); still.invalidate(); }
        };

        const getTimeline = (frame) => {
            const track = frame.track || {};
            const key = `${track.path || ''}|${track.title || ''}|${Math.round(frame.duration || 0)}`;
            if (timeline && timelineKey === key && timelineLines === frame.lines) return timeline;
            timelineKey = key;
            timelineLines = frame.lines;
            timeline = D.build(frame.lines, frame.duration || track.duration, track.title || track.path || '', Scripts.find(track));
            stats.entries = timeline.entries.length;
            return timeline;
        };

        const plateOf = (id) => {
            if (plates.has(id)) return plates.get(id);
            const factory = P.get(id) || P.get('portrait');
            let plate = null;
            try { plate = factory(ctx); } catch (error) { console.error('[mv] plate', id, error); stats.errors += 1; }
            plates.set(id, plate);
            return plate;
        };

        const readableLine = l => l && Runtime.readableText(l.fullText);

        const buildF = (frame, entry, s) => {
            const t = frame.playbackTime;
            const lines = frame.lines;
            const shot = entry.lines.map(i => lines[i]).filter(readableLine);
            let line = null;
            for (const l of shot) if (t >= l.startTime - 0.35) line = l;
            if (!line && shot.length) line = shot[0];
            const display = s.showTranslation ? line : (line && { ...line, translation: '' });
            let prev = null;
            if (line) for (let i = line.index - 1; i >= 0; i -= 1) if (readableLine(lines[i])) { prev = lines[i]; break; }
            let next = null;
            for (let i = Math.max(0, frame.currentLineIndex + 1); i < lines.length; i += 1) if (readableLine(lines[i]) && lines[i].startTime > t) { next = lines[i]; break; }
            const a = onset.update(frame);
            const k = s.reducedMotion ? 0 : s.audioReactivity;
            const track = frame.track || {};
            return {
                t,
                lt: t - entry.start,
                p: clamp((t - entry.start) / Math.max(0.01, entry.end - entry.start)),
                entry,
                shot: s.showTranslation ? shot : shot.map(l => ({ ...l, translation: '' })),
                line: display,
                prev,
                next,
                lines,
                duration: frame.duration || track.duration || 0,
                track: { title: track.title || '', artist: track.artist || '', album: track.album || '' },
                audio: { power: (frame.audio?.power || 0) * k, bass: (frame.audio?.bass || 0) * k, impact: (a.impact || 0) * k },
                W: eng.size.W,
                H: eng.size.H
            };
        };

        const draw = (frame, s) => {
            resize();
            const tl = getTimeline(frame);
            const entry = tl.at(frame.playbackTime);
            if (!entry) return;
            const plate = plateOf(entry.plate);
            const f = buildF(frame, entry, s);
            let post = {};
            try {
                if (plate) post = plate.render(f, eng.hdr) || {};
                else eng.clear(eng.hdr, [0.01, 0.01, 0.02]);
            } catch (error) {
                stats.errors += 1;
                if (stats.errors < 5) console.error('[mv] render', entry.plate, error);
                eng.clear(eng.hdr, [0.01, 0.01, 0.02]);
            }
            // 切镜：前 0.18 秒色散冲一下；副歌第一镜闪白
            const k = f.lt;
            const out = { ...post };
            if (!s.reducedMotion) {
                out.ca = (out.ca ?? 0.15) + (1 - prog(k, 0, 0.18)) * 2.2 * (entry.index > 0 ? 1 : 0);
                if (entry.flash) out.flash = Math.max(out.flash || 0, (1 - prog(k, 0, 0.35)) * 0.75);
            } else {
                out.shake = 0;
            }
            out.bloom = (out.bloom ?? 0.55) * s.bloom;
            out.halation = (out.halation ?? 0.12) * s.bloom;
            out.grain = (out.grain ?? 0.35) * s.grain;
            eng.present(out, frame.playbackTime);
            stats.draws += 1;
            stats.plate = entry.plate;
        };

        mode.updateFrame = (frame) => {
            if (mode.destroyed || paused || !eng || lost) return;
            frame = Utils.withPlainLyrics(frame);
            latestFrame = frame;
            const s = settings();
            if (frame.lines !== fontLines) {
                fontLines = frame.lines;
                fontsReady = Utils.loadLyricFont(frame.lines, [500, 800, 900], () => { fontsReady = true; redraw(); }, frame.track?.title || '');
            }
            void fontsReady;
            const aim = 1000 / (FPS[s.quality] || 30);
            const now = frame.now ?? performance.now();
            if (now < lastDraw) lastDraw = -Infinity;
            if (frame.isPlaying && now - lastDraw < aim - 3) return;
            if (!frame.isPlaying && still.same(frame, `${eng.size.w}x${eng.size.h}|${stats.draws ? 1 : 0}`)) return;
            if (frame.isPlaying) still.invalidate();
            lastDraw = now - lastDraw < aim * 2 ? lastDraw + aim : now;
            draw(frame, s);
        };

        const redraw = () => { still.invalidate(); lastDraw = -Infinity; if (latestFrame) mode.updateFrame(latestFrame); };
        const baseUpdateConfig = mode.updateConfig;
        mode.updateConfig = (config) => {
            const before = settings().nova;
            baseUpdateConfig(config);
            const after = settings().nova;
            if (before !== after) loadArt(after);
            resize();
            redraw();
        };
        mode.resize = () => { resize(); redraw(); };
        mode.updateTheme = () => redraw();
        mode.updateLyrics = () => { timeline = null; redraw(); };
        mode.updateTrack = () => { timeline = null; onset.reset(); redraw(); };
        mode.suspend = () => { paused = true; mode.root.classList.add('is-suspended'); };
        mode.resume = () => { paused = false; mode.root.classList.remove('is-suspended'); redraw(); };
        mode.getDebugSnapshot = () => ({
            initialized: Boolean(eng), ready: !eng || stats.draws > 0, draws: stats.draws, plate: stats.plate,
            entries: stats.entries, errors: stats.errors, buffer: eng ? `${eng.size.w}x${eng.size.h}` : '',
            timeline: timeline ? timeline.entries.map(e => [e.plate, +e.start.toFixed(2), +e.end.toFixed(2), e.kind]) : []
        });

        if (eng) {
            const onLost = (event) => { event.preventDefault(); lost = true; };
            const onRestored = () => { lost = false; redraw(); };
            mode.scope.listen(canvas, 'webglcontextlost', onLost);
            mode.scope.listen(canvas, 'webglcontextrestored', onRestored);
            mode.scope.add(() => {
                plates.forEach(p => { try { p?.dispose?.(); } catch (_) { /* 已释放 */ } });
                plates.clear();
                const gl = eng.renderer.getContext();
                eng.dispose();
                if (Runtime.releaseWebGLContext) Runtime.releaseWebGLContext(gl);
                eng = null;
            });
            loadArt(settings().nova);
            resize();
        }
        return mode;
    };

    global.MusicStageMvScripts = Scripts;
    global.MusicStageMvManager = Object.freeze({ create: createManager });
})(window);
