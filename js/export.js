/* =====================================================================
 *  MP4 EXPORT — 100 % in the browser (WebCodecs + mp4-muxer).
 *  Frames are rendered OFFLINE (not real-time): frame i = renderer.render(t = i / fps).
 * ===================================================================== */
function pickVideoCodec(w, h, fps, bitrate) {
  const mbs = Math.ceil(w / 16) * Math.ceil(h / 16) * fps;
  const lvl = mbs <= 245760 ? '28' : mbs <= 522240 ? '2A' : '33';
  return [
    { codec: 'avc1.6400' + lvl, mux: 'avc', label: 'H.264 High' },
    { codec: 'avc1.4d00' + lvl, mux: 'avc', label: 'H.264 Main' },
    { codec: 'avc1.4200' + lvl, mux: 'avc', label: 'H.264 Baseline' },
    { codec: 'vp09.00.50.08', mux: 'vp9', label: 'VP9' },
    { codec: 'av01.0.12M.08', mux: 'av1', label: 'AV1' }
  ].map(c => ({ ...c, cfg: { codec: c.codec, width: w, height: h, bitrate, framerate: fps, bitrateMode: 'variable', latencyMode: 'quality' } }));
}
async function chooseVideo(w, h, fps, bitrate) {
  for (const c of pickVideoCodec(w, h, fps, bitrate)) for (const hw of ['prefer-hardware', 'no-preference', 'prefer-software']) {
    try { const r = await VideoEncoder.isConfigSupported({ ...c.cfg, hardwareAcceleration: hw }); if (r.supported) return { ...c, cfg: { ...c.cfg, hardwareAcceleration: hw }, hw }; } catch (e) { }
  }
  return null;
}
async function chooseAudio(sr) {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const c of [{ codec: 'mp4a.40.2', mux: 'aac', label: 'AAC' }, { codec: 'opus', mux: 'opus', label: 'Opus (fallback)' }]) {
    try { const cfg = { codec: c.codec, sampleRate: sr, numberOfChannels: 2, bitrate: 192000 }; const r = await AudioEncoder.isConfigSupported(cfg); if (r.supported) return { ...c, cfg }; } catch (e) { }
  }
  return null;
}

async function exportMP4(opts) {
  const { P, W, H, fps, mbps, audio, onStatus, onProgress, isCancelled } = opts;
  if (typeof VideoEncoder === 'undefined') throw new Error('This browser has no WebCodecs (VideoEncoder). Use desktop Chrome or Edge.');
  if (typeof Mp4Muxer === 'undefined') throw new Error('mp4-muxer failed to load.');
  const bitrate = Math.round(mbps * 1e6), dur = P.dur, total = Math.max(1, Math.round(dur * fps));
  const vsel = await chooseVideo(W, H, fps, bitrate); if (!vsel) throw new Error(`No supported video encoder for ${W}×${H} @ ${fps} fps. Try 720p or 30 fps.`);
  const sr = audio ? audio.sr : 48000, asel = audio ? await chooseAudio(sr) : null;
  onStatus(`Video: ${vsel.label} (${vsel.hw === 'prefer-hardware' ? 'hardware' : 'software'}) · Audio: ${asel ? asel.label : audio ? 'none supported — exporting silent video' : 'none'}`);

  const target = new Mp4Muxer.ArrayBufferTarget();
  const muxer = new Mp4Muxer.Muxer({ target, video: { codec: vsel.mux, width: W, height: H, frameRate: fps }, ...(asel ? { audio: { codec: asel.mux, numberOfChannels: 2, sampleRate: sr } } : {}), fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  let fatal = null;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { fatal = e; } });
  venc.configure(vsel.cfg);

  // ---- audio first (fast)
  if (asel) {
    const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => { fatal = e; } });
    aenc.configure(asel.cfg);
    const L = audio.buffer.getChannelData(0), R = audio.buffer.numberOfChannels > 1 ? audio.buffer.getChannelData(1) : L, block = sr, maxS = Math.min(L.length, Math.ceil(dur * sr));
    for (let pos = 0; pos < maxS; pos += block) {
      const n = Math.min(block, maxS - pos), d = new Float32Array(n * 2); d.set(L.subarray(pos, pos + n), 0); d.set(R.subarray(pos, pos + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(pos / sr * 1e6), data: d });
      aenc.encode(ad); ad.close();
      while (aenc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 2));
      if (fatal) throw fatal;
    }
    await aenc.flush(); aenc.close();
  }

  // ---- video
  const r = new Renderer().prepare(P, W, H);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { alpha: false });
  const t0 = performance.now(), kf = Math.max(1, Math.round(fps * 2)), frameDur = Math.round(1e6 / fps);
  for (let i = 0; i < total; i++) {
    if (isCancelled()) { try { venc.close(); } catch (e) { } throw new Error('cancelled'); }
    r.render(ctx, i / fps);
    const vf = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: frameDur });
    venc.encode(vf, { keyFrame: i % kf === 0 }); vf.close();
    if (fatal) throw fatal;
    while (venc.encodeQueueSize > 12) await new Promise(res => setTimeout(res, 1));
    if (i % 6 === 0) { onProgress(i + 1, total, performance.now() - t0); await yieldUI(); }
  }
  await venc.flush(); venc.close(); if (fatal) throw fatal;
  muxer.finalize();
  onProgress(total, total, performance.now() - t0);
  return { blob: new Blob([target.buffer], { type: 'video/mp4' }), codec: vsel.label, audio: asel ? asel.label : 'none', ms: performance.now() - t0 };
}
