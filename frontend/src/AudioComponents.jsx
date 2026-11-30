import React, { useState, useRef, useEffect } from "react";
import { api, imgUrl, specUrl } from "./api";
import { Badge, pct } from "./ui";

// Encode Float32Array PCM samples into a standard 16-bit mono WAV File object
function encodeWavFile(samples, sampleRate, filename = "recording.wav") {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new File([buffer], filename, { type: "audio/wav" });
}

// Convert any browser-supported audio file (WAV, MP3, OGG, WEBM) into 16kHz mono WAV File
export async function normalizeAudioFileToWav(file) {
  const arrayBuf = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuf);
    const targetSr = 16000;
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * targetSr)), targetSr);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    const stem = (file.name || "audio").replace(/\.[^.]+$/, "");
    return encodeWavFile(rendered.getChannelData(0), targetSr, `${stem}.wav`);
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function WaveformBars({ values = [], height = 44, color = "#6366f1" }) {
  const bars = values.length ? values : Array.from({ length: 48 }, () => 0.08);
  return (
    <div className="flex items-center gap-[2px] w-full bg-slate-900 rounded-lg px-2 py-1.5" style={{ height }}>
      {bars.map((v, idx) => (
        <div
          key={idx}
          className="flex-1 rounded-full transition-all duration-75"
          style={{
            height: `${Math.max(10, Math.min(100, v * 100))}%`,
            backgroundColor: color,
          }}
        />
      ))}
    </div>
  );
}

export function AudioRecorderButton({ onRecorded, toast, label = "Record Mic" }) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [liveBars, setLiveBars] = useState([]);
  const stateRef = useRef({ stream: null, ctx: null, proc: null, chunks: [], timer: null, start: 0 });

  const stop = async () => {
    const s = stateRef.current;
    clearInterval(s.timer);
    if (s.proc) s.proc.disconnect();
    if (s.stream) s.stream.getTracks().forEach((t) => t.stop());
    const sr = s.ctx?.sampleRate || 16000;
    if (s.ctx) await s.ctx.close().catch(() => {});
    setRecording(false);
    setLiveBars([]);

    const totalLen = s.chunks.reduce((acc, c) => acc + c.length, 0);
    if (totalLen < sr * 0.3) {
      toast?.("Recording too short (minimum 0.3s)", true);
      return;
    }
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const c of s.chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    const wavFile = encodeWavFile(merged, sr, `mic_${Date.now()}.wav`);
    onRecorded(wavFile);
  };

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      const chunks = [];

      proc.onaudioprocess = (e) => {
        const input = e.inputBuffer.getChannelData(0);
        chunks.push(new Float32Array(input));
        let peak = 0;
        for (let i = 0; i < input.length; i++) {
          const a = Math.abs(input[i]);
          if (a > peak) peak = a;
        }
        setLiveBars((prev) => [...prev.slice(-39), Math.min(1, peak * 2.5)]);
      };

      source.connect(proc);
      proc.connect(ctx.destination);
      stateRef.current = {
        stream,
        ctx,
        proc,
        chunks,
        start: Date.now(),
        timer: setInterval(() => {
          const sec = (Date.now() - stateRef.current.start) / 1000;
          setElapsed(sec);
          if (sec >= 10) stop();
        }, 100),
      };
      setElapsed(0);
      setRecording(true);
    } catch (e) {
      toast?.("Microphone unavailable: " + e.message, true);
    }
  };

  useEffect(() => () => {
    if (stateRef.current.stream) stateRef.current.stream.getTracks().forEach((t) => t.stop());
    clearInterval(stateRef.current.timer);
  }, []);

  if (!recording) {
    return (
      <button type="button" className="btn flex items-center gap-1.5" onClick={start}>
        <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" /> {label}
      </button>
    );
  }
  return (
    <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-lg">
      <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping" />
      <span className="text-xs font-mono text-rose-800">{elapsed.toFixed(1)}s</span>
      <div className="w-24">
        <WaveformBars values={liveBars} height={24} color="#e11d48" />
      </div>
      <button type="button" className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-medium" onClick={stop}>
        Stop Recording
      </button>
    </div>
  );
}

export function AudioDatasetManager({ pid, project, toast, reload }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn, ok) => {
    try {
      await fn();
      if (ok) toast(ok);
      reload();
    } catch (e) {
      toast(e.message, true);
    }
  };

  const uploadAudioFiles = async (cid, rawFiles) => {
    if (!rawFiles?.length) return;
    setBusy(true);
    try {
      const converted = [];
      for (const f of [...rawFiles]) {
        try {
          converted.push(await normalizeAudioFileToWav(f));
        } catch {
          converted.push(f);
        }
      }
      const r = await api.uploadAudio(cid, converted);
      toast(`${r.saved} audio clip(s) added${r.errors.length ? `, ${r.errors.length} rejected: ${r.errors[0]}` : ""}`, r.errors.length > 0 && r.saved === 0);
      reload();
    } catch (e) {
      toast(e.message, true);
    }
    setBusy(false);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h1 className="text-xl font-semibold">Audio Dataset Manager</h1>
          <p className="text-xs text-slate-500">Record microphone clips (0.3s–15s) or upload WAV/MP3 files. Each clip is automatically converted into a Log-Mel Spectrogram.</p>
        </div>
      </div>

      <div className="flex gap-2 mb-4 max-w-2xl">
        <input className="inp" placeholder="New sound class (e.g. Clap, Whistle, Background)" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn whitespace-nowrap" disabled={!name.trim()} onClick={() => run(async () => { await api.addClass(pid, name); setName(""); }, "Class added")}>
          Add class
        </button>
        <button className="btn2 whitespace-nowrap" onClick={() => run(async () => { const r = await api.loadSample(pid); toast(`Loaded ${r.saved} sample audio clips (${r.classes.join(", ")})`); }, null)}>
          Load sample audio
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        {project.classes.map((c) => (
          <div key={c.id} className="card" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); uploadAudioFiles(c.id, e.dataTransfer.files); }}>
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2">
                <b>{c.name}</b>
                <Badge color="indigo">{c.images.length} clips</Badge>
              </div>
              <div className="flex gap-2 text-sm">
                <button className="btn2" onClick={() => { const n = prompt("Rename class", c.name); if (n) run(() => api.renameClass(c.id, n), "Renamed"); }}>Rename</button>
                <button className="btn2" onClick={() => confirm(`Delete class ${c.name}?`) && run(() => api.deleteClass(c.id), "Class deleted")}>Delete</button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 mb-3">
              <AudioRecorderButton toast={toast} label="Record Sample" onRecorded={(wav) => uploadAudioFiles(c.id, [wav])} />
              <label className="btn2 cursor-pointer">
                {busy ? "Processing…" : "Upload WAV / MP3"}
                <input type="file" multiple accept=".wav,.mp3,.ogg,.webm,audio/*" className="hidden" onChange={(e) => { uploadAudioFiles(c.id, e.target.files); e.target.value = ""; }} />
              </label>
            </div>

            <div className="space-y-2 max-h-80 overflow-auto pr-1">
              {c.images.map((s) => (
                <div key={s.id} className="border rounded-lg p-2 bg-slate-50 flex items-center gap-3">
                  <img src={specUrl(s.id)} alt="Spectrogram" className="w-16 h-12 object-cover rounded border bg-slate-900 shrink-0" title="Log-Mel Spectrogram" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                      <span className="truncate font-medium">{s.filename.replace(/^[a-f0-9]+_/, "")}</span>
                      <span className="shrink-0 ml-2 font-mono">{s.duration_sec ? `${s.duration_sec}s` : ""} · {s.sample_rate ? `${(s.sample_rate / 1000).toFixed(1)}kHz` : "16kHz"}</span>
                    </div>
                    <audio controls preload="none" src={imgUrl(s.id)} className="w-full h-7" />
                  </div>
                  <button className="text-red-600 hover:bg-red-50 px-2 py-1 rounded text-xs" onClick={() => run(() => api.deleteImage(s.id))}>✕</button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LiveAudioPredict({ pid, toast }) {
  const [res, setRes] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [busy, setBusy] = useState(false);

  const classifyFile = async (rawFile) => {
    if (!rawFile) return;
    setBusy(true);
    try {
      let fileToSend = rawFile;
      try {
        fileToSend = await normalizeAudioFileToWav(rawFile);
      } catch {}
      setAudioUrl(URL.createObjectURL(fileToSend));
      const out = await api.predictAudio(pid, fileToSend);
      setRes(out);
    } catch (e) {
      toast(e.message, true);
    }
    setBusy(false);
  };

  const probs = res ? Object.entries(res.probabilities).map(([name, p]) => ({ name, p })).sort((a, b) => b.p - a.p) : [];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-3">Live Audio Prediction</h1>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card space-y-3">
          <b>Audio Input (Microphone or WAV/MP3)</b>
          <div className="flex flex-wrap items-center gap-2">
            <AudioRecorderButton toast={toast} label="Start Recording" onRecorded={classifyFile} />
            <label className="btn2 cursor-pointer">
              {busy ? "Analyzing…" : "Upload WAV / MP3"}
              <input type="file" accept=".wav,.mp3,.ogg,.webm,audio/*" className="hidden" onChange={(e) => { classifyFile(e.target.files[0]); e.target.value = ""; }} />
            </label>
          </div>

          {audioUrl && <audio controls src={audioUrl} className="w-full" />}

          {res && (
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <div className="text-xs text-slate-500 mb-1">Waveform ({res.duration}s @ {res.sample_rate}Hz)</div>
                <WaveformBars values={res.waveform} height={96} color="#6366f1" />
              </div>
              <div>
                <div className="text-xs text-slate-500 mb-1">Generated Spectrogram</div>
                <img src={res.spectrogram_b64} alt="Spectrogram" className="w-full h-24 object-cover rounded-lg border" />
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <b>Prediction Result</b>
          {!res ? (
            <p className="text-slate-500 mt-2 text-sm">Record a sound clip or upload an audio file to classify.</p>
          ) : (
            <div className="mt-2">
              <div className="text-3xl font-semibold text-indigo-700">{res.predicted}</div>
              <div className="text-slate-500 text-sm">
                Confidence {pct(res.confidence)} · model v{res.model_version} · {res.duration}s ({res.sample_rate} Hz)
              </div>
              <div className="mt-4 space-y-2">
                {probs.map((x) => (
                  <div key={x.name}>
                    <div className="flex justify-between text-sm">
                      <span>{x.name}</span>
                      <span>{pct(x.p)}</span>
                    </div>
                    <div className="h-2 bg-slate-200 rounded">
                      <div className="h-2 bg-indigo-600 rounded" style={{ width: pct(x.p) }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}