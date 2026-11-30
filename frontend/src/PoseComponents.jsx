import React, { useState, useRef, useEffect } from "react";
import { api } from "./api";
import { Badge, pct } from "./ui";

// Standard MediaPipe 33-landmark skeleton connections
const POSE_CONNECTIONS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [27, 31],
  [24, 26], [26, 28], [28, 30], [28, 32],
  [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5], [5, 6], [6, 8],
];

let _landmarkerPromise = null;
async function getPoseLandmarker() {
  if (!_landmarkerPromise) {
    _landmarkerPromise = (async () => {
      const vision = await import(/* @vite-ignore */ "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm");
      const fileset = await vision.FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
      );
      return vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
      });
    })().catch((err) => {
      _landmarkerPromise = null;
      throw err;
    });
  }
  return _landmarkerPromise;
}

export function drawSkeleton(ctx, landmarks, width, height, color = "#10b981") {
  if (!landmarks?.length) return;
  ctx.lineWidth = Math.max(2, width / 160);
  ctx.strokeStyle = color;
  for (const [a, b] of POSE_CONNECTIONS) {
    const p1 = landmarks[a];
    const p2 = landmarks[b];
    if (!p1 || !p2 || (p1.visibility ?? 1) < 0.25 || (p2.visibility ?? 1) < 0.25) continue;
    ctx.beginPath();
    ctx.moveTo(p1.x * width, p1.y * height);
    ctx.lineTo(p2.x * width, p2.y * height);
    ctx.stroke();
  }
  ctx.fillStyle = "#f59e0b";
  const r = Math.max(2.5, width / 110);
  for (const lm of landmarks) {
    if (!lm || (lm.visibility ?? 1) < 0.25) continue;
    ctx.beginPath();
    ctx.arc(lm.x * width, lm.y * height, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function PoseThumbnail({ landmarksJson }) {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, c.width, c.height);
    try {
      const lms = typeof landmarksJson === "string" ? JSON.parse(landmarksJson) : landmarksJson;
      drawSkeleton(ctx, lms, c.width, c.height, "#38bdf8");
    } catch {}
  }, [landmarksJson]);
  return <canvas ref={ref} width={72} height={72} className="w-full aspect-square rounded border border-slate-700 bg-slate-900" />;
}

function WebcamPoseTracker({ onLandmarks, toast, active, setActive }) {
  const vidRef = useRef();
  const canvasRef = useRef();
  const streamRef = useRef();
  const rafRef = useRef();
  const [status, setStatus] = useState("Camera off");

  const stop = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setActive(false);
    setStatus("Camera off");
    onLandmarks(null);
  };

  const start = async () => {
    try {
      setStatus("Loading MediaPipe Pose model…");
      const landmarker = await getPoseLandmarker();
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 } });
      streamRef.current = stream;
      const vid = vidRef.current;
      vid.srcObject = stream;
      await vid.play();
      setActive(true);
      setStatus("Detecting 33 body landmarks");

      let lastTime = -1;
      const loop = () => {
        if (!streamRef.current) return;
        const c = canvasRef.current;
        if (c && vid.readyState >= 2) {
          c.width = vid.videoWidth || 480;
          c.height = vid.videoHeight || 360;
          const ctx = c.getContext("2d");
          ctx.drawImage(vid, 0, 0, c.width, c.height);
          if (vid.currentTime !== lastTime) {
            lastTime = vid.currentTime;
            const res = landmarker.detectForVideo(vid, performance.now());
            const lms = res?.landmarks?.[0] || null;
            onLandmarks(lms);
            if (lms) drawSkeleton(ctx, lms, c.width, c.height, "#10b981");
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (e) {
      stop();
      toast?.("Pose camera error: " + e.message, true);
    }
  };

  useEffect(() => stop, []);

  return (
    <div className="space-y-2">
      <div className="relative bg-slate-900 rounded-lg overflow-hidden aspect-video flex items-center justify-center">
        <video ref={vidRef} muted playsInline className="hidden" />
        <canvas ref={canvasRef} className={`w-full h-full object-contain ${active ? "" : "hidden"}`} />
        {!active && <div className="text-xs text-slate-400 p-4 text-center">{status}</div>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={start} disabled={active}>Start Pose Camera</button>
          <button type="button" className="btn2" onClick={stop} disabled={!active}>Stop Camera</button>
        </div>
        <span className="text-xs text-slate-500">{status}</span>
      </div>
    </div>
  );
}

export function PoseDatasetManager({ pid, project, toast, reload }) {
  const [name, setName] = useState("");
  const [camActive, setCamActive] = useState(false);
  const [capturingCid, setCapturingCid] = useState(null);
  const latestLmsRef = useRef(null);
  const [hasPose, setHasPose] = useState(false);

  const handleLandmarks = (lms) => {
    latestLmsRef.current = lms;
    setHasPose(Boolean(lms));
  };

  const run = async (fn, ok) => {
    try {
      await fn();
      if (ok) toast(ok);
      reload();
    } catch (e) {
      toast(e.message, true);
    }
  };

  const captureBurst = async (cid, className, count = 10) => {
    if (!latestLmsRef.current) {
      toast("No body pose detected in camera yet. Step back so your upper body is visible.", true);
      return;
    }
    setCapturingCid(cid);
    const batch = [];
    for (let i = 0; i < count; i++) {
      if (latestLmsRef.current) {
        batch.push(latestLmsRef.current.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z, visibility: lm.visibility ?? 0.99 })));
      }
      await new Promise((r) => setTimeout(r, 120));
    }
    try {
      const r = await api.uploadPoses(cid, batch, className);
      toast(`Captured ${r.saved} pose sample(s) for ${className}`);
      reload();
    } catch (e) {
      toast(e.message, true);
    }
    setCapturingCid(null);
  };

  return (
    <div>
      <div className="mb-3">
        <h1 className="text-xl font-semibold">Pose Dataset Manager</h1>
        <p className="text-xs text-slate-500">Create pose classes (e.g., Standing, Sitting, Hands Up), start the MediaPipe Pose Camera, and capture 33-point skeleton landmarks.</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <div className="card lg:col-span-1">
          <div className="flex items-center justify-between mb-2">
            <b>Live Landmark Detector</b>
            <Badge color={hasPose ? "emerald" : "slate"}>{hasPose ? "33 Landmarks Tracked" : "No Pose"}</Badge>
          </div>
          <WebcamPoseTracker onLandmarks={handleLandmarks} toast={toast} active={camActive} setActive={setCamActive} />
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="flex gap-2">
            <input className="inp" placeholder="New pose class (e.g. Standing, Sitting, Hands Up)" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn whitespace-nowrap" disabled={!name.trim()} onClick={() => run(async () => { await api.addClass(pid, name); setName(""); }, "Class added")}>
              Add class
            </button>
            <button className="btn2 whitespace-nowrap" onClick={() => run(async () => { const r = await api.loadSample(pid); toast(`Loaded ${r.saved} sample poses (${r.classes.join(", ")})`); }, null)}>
              Load sample poses
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {project.classes.map((c) => (
              <div key={c.id} className="card">
                <div className="flex justify-between items-center mb-2">
                  <div className="flex items-center gap-2">
                    <b>{c.name}</b>
                    <Badge color="amber">{c.images.length} poses</Badge>
                  </div>
                  <div className="flex gap-1 text-xs">
                    <button className="btn2" onClick={() => { const n = prompt("Rename class", c.name); if (n) run(() => api.renameClass(c.id, n), "Renamed"); }}>Rename</button>
                    <button className="btn2" onClick={() => confirm(`Delete class ${c.name}?`) && run(() => api.deleteClass(c.id), "Class deleted")}>Delete</button>
                  </div>
                </div>

                <div className="flex gap-2 mb-3">
                  <button
                    type="button"
                    className="btn text-xs"
                    disabled={!camActive || !hasPose || capturingCid === c.id}
                    onClick={() => captureBurst(c.id, c.name, 10)}
                  >
                    {capturingCid === c.id ? "Capturing 10 frames…" : "Burst Record (10 Poses)"}
                  </button>
                  <button
                    type="button"
                    className="btn2 text-xs"
                    disabled={!camActive || !hasPose || capturingCid === c.id}
                    onClick={() => captureBurst(c.id, c.name, 1)}
                  >
                    +1 Pose
                  </button>
                </div>

                <div className="grid grid-cols-5 gap-1.5 max-h-48 overflow-auto">
                  {c.images.map((s) => (
                    <div key={s.id} className="relative group">
                      <PoseThumbnail landmarksJson={s.landmarks_json} />
                      <button
                        className="absolute top-0 right-0 bg-red-600 text-white text-[10px] px-1 rounded hidden group-hover:block"
                        onClick={() => run(() => api.deleteImage(s.id))}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LivePosePredict({ pid, toast }) {
  const [camActive, setCamActive] = useState(false);
  const [res, setRes] = useState(null);
  const [landmarkCount, setLandmarkCount] = useState(0);
  const latestLmsRef = useRef(null);
  const busyRef = useRef(false);

  const handleLandmarks = (lms) => {
    latestLmsRef.current = lms;
    setLandmarkCount(lms ? lms.length : 0);
  };

  useEffect(() => {
    if (!camActive) return;
    const timer = setInterval(async () => {
      const lms = latestLmsRef.current;
      if (!lms || busyRef.current) return;
      busyRef.current = true;
      try {
        const clean = lms.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z, visibility: lm.visibility ?? 0.99 }));
        const pred = await api.predictPose(pid, clean);
        setRes(pred);
      } catch (e) {
        toast?.(e.message, true);
      }
      busyRef.current = false;
    }, 500);
    return () => clearInterval(timer);
  }, [camActive, pid]);

  const probs = res ? Object.entries(res.probabilities).map(([name, p]) => ({ name, p })).sort((a, b) => b.p - a.p) : [];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-3">Live Pose Prediction</h1>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card space-y-2">
          <div className="flex justify-between items-center">
            <b>Webcam Skeleton Feed</b>
            <Badge color={landmarkCount ? "emerald" : "slate"}>{landmarkCount} Landmarks</Badge>
          </div>
          <WebcamPoseTracker onLandmarks={handleLandmarks} toast={toast} active={camActive} setActive={setCamActive} />
          <p className="text-xs text-slate-500">Landmarks are extracted in real time in your browser via MediaPipe and classified twice per second.</p>
        </div>

        <div className="card">
          <b>Detected Pose Class</b>
          {!res ? (
            <p className="text-slate-500 mt-2 text-sm">Start the Pose Camera and stand in view to classify your body pose.</p>
          ) : (
            <div className="mt-2">
              <div className="text-3xl font-semibold text-indigo-700">{res.predicted}</div>
              <div className="text-slate-500 text-sm">Confidence {pct(res.confidence)} · model v{res.model_version} · 33 keypoints</div>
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