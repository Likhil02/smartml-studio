import React, { useState, useRef, useEffect } from "react";
import { LineChart, Line, BarChart, Bar, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { api, imgUrl, apiUrl } from "./api";
import { Spinner, Empty, ErrorBox, Badge, Stat, Modal, pct, fix, useLoad } from "./ui";
import { AudioDatasetManager, LiveAudioPredict } from "./AudioComponents";
import { PoseDatasetManager, LivePosePredict } from "./PoseComponents";

const TYPE_BADGE = { image: ["Image", "indigo"], audio: ["Audio", "emerald"], pose: ["Pose", "amber"] };

const PROJECT_TEMPLATES = [
  {
    type: "image",
    title: "Image Project",
    subtitle: "Teach a model to classify images from files or your webcam.",
    accent: "from-blue-500 to-indigo-600",
    pillBg: "bg-blue-50 text-blue-700 border-blue-200",
    defaultName: "Image Classifier",
    icon: (
      <svg viewBox="0 0 64 64" className="w-14 h-14">
        <rect x="8" y="14" width="48" height="36" rx="8" fill="#e8f0fe" stroke="#1a73e8" strokeWidth="2.5" />
        <circle cx="24" cy="27" r="4.5" fill="#1a73e8" />
        <path d="M14 44 L27 32 L36 40 L43 34 L50 44 Z" fill="#4285f4" />
      </svg>
    ),
  },
  {
    type: "audio",
    title: "Audio Project",
    subtitle: "Teach a model to classify sounds using your mic or WAV/MP3 clips.",
    accent: "from-emerald-500 to-teal-600",
    pillBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
    defaultName: "Sound Classifier",
    icon: (
      <svg viewBox="0 0 64 64" className="w-14 h-14">
        <rect x="8" y="14" width="48" height="36" rx="8" fill="#e6f4ea" stroke="#1e8e3e" strokeWidth="2.5" />
        <rect x="18" y="28" width="4" height="10" rx="2" fill="#1e8e3e" />
        <rect x="25" y="22" width="4" height="22" rx="2" fill="#34a853" />
        <rect x="32" y="19" width="4" height="28" rx="2" fill="#1e8e3e" />
        <rect x="39" y="24" width="4" height="18" rx="2" fill="#34a853" />
        <rect x="46" y="29" width="4" height="8" rx="2" fill="#1e8e3e" />
      </svg>
    ),
  },
  {
    type: "pose",
    title: "Pose Project",
    subtitle: "Teach a model to recognize 33-point body poses from your webcam.",
    accent: "from-amber-500 to-orange-600",
    pillBg: "bg-amber-50 text-amber-800 border-amber-200",
    defaultName: "Pose Classifier",
    icon: (
      <svg viewBox="0 0 64 64" className="w-14 h-14">
        <rect x="8" y="14" width="48" height="36" rx="8" fill="#fef7e0" stroke="#f9ab00" strokeWidth="2.5" />
        <circle cx="32" cy="22" r="4" fill="#e37400" />
        <path d="M20 26 L32 30 L44 26 M32 30 L32 39 M32 39 L24 47 M32 39 L40 47" stroke="#e37400" strokeWidth="3" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
];

export function Dashboard({ open, toast }) {
  const { data, error, loading, reload } = useLoad(api.projects, []);
  const [m, setM] = useState(false);
  const [creatingType, setCreatingType] = useState(null);
  const [f, setF] = useState({ name: "", description: "", project_type: "image" });

  const quickCreate = async (tpl) => {
    if (creatingType) return;
    setCreatingType(tpl.type);
    try {
      const num = (data?.length || 0) + 1;
      const p = await api.createProject({
        name: `${tpl.defaultName} #${num}`,
        description: tpl.subtitle,
        project_type: tpl.type,
      });
      toast(`${tpl.title} ready`);
      open(p.id);
    } catch (e) {
      toast(e.message, true);
    }
    setCreatingType(null);
  };

  const create = async () => {
    try {
      const p = await api.createProject(f);
      setM(false);
      setF({ name: "", description: "", project_type: "image" });
      toast("Project created");
      open(p.id);
    } catch (e) {
      toast(e.message, true);
    }
  };

  const delProj = async (e, id, name) => {
    e.stopPropagation();
    if (!confirm(`Delete "${name}"?`)) return;
    try {
      await api.deleteProject(id);
      toast("Project deleted");
      reload();
    } catch (err) {
      toast(err.message, true);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-8">
      {/* Teachable Machine Style Hero Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm">
        <div className="grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
              No-Code Machine Learning Studio
            </div>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900 leading-tight">
              Train a computer to recognize your own <span className="text-[#1a73e8]">images, sounds, &amp; poses.</span>
            </h1>
            <p className="text-slate-600 text-sm md:text-base max-w-2xl">
              A fast, visual way to build machine learning models with dataset quality analysis, live hyperparameter tuning, evaluation metrics, and model versioning — no coding required.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button className="btn px-5 py-2.5 text-sm shadow-sm" onClick={() => quickCreate(PROJECT_TEMPLATES[0])}>
                Get Started
              </button>
              <button className="btn2 px-4 py-2.5 text-sm" onClick={() => setM(true)}>
                + Custom Project
              </button>
            </div>
          </div>

          {/* 1 - 2 - 3 Teachable Machine Visual Steps */}
          <div className="lg:col-span-5 grid grid-cols-3 gap-3">
            {[
              { step: "1", title: "Gather", desc: "Capture webcam, mic, pose, or upload files into classes.", color: "bg-blue-50 text-blue-700 border-blue-100" },
              { step: "2", title: "Train", desc: "Train MobileNetV2 or Pose MLP in seconds with live curves.", color: "bg-emerald-50 text-emerald-700 border-emerald-100" },
              { step: "3", title: "Export", desc: "Test live predictions, inspect confusion matrix & export .keras.", color: "bg-amber-50 text-amber-800 border-amber-100" },
            ].map((s) => (
              <div key={s.step} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col justify-between">
                <div className={`w-7 h-7 rounded-full border flex items-center justify-center text-xs font-bold mb-2 ${s.color}`}>
                  {s.step}
                </div>
                <div>
                  <div className="font-semibold text-sm text-slate-900">{s.title}</div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-snug">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Start a New Project — 3 Big Teachable Machine Cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">New Project</h2>
            <p className="text-xs text-slate-500">Click any card below to launch the interactive studio immediately</p>
          </div>
        </div>
        <div className="grid md:grid-cols-3 gap-5">
          {PROJECT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.type}
              type="button"
              disabled={Boolean(creatingType)}
              onClick={() => quickCreate(tpl)}
              className="tm-card p-6 text-left flex flex-col justify-between group cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  {tpl.icon}
                  <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${tpl.pillBg}`}>
                    {creatingType === tpl.type ? "Opening…" : "Standard"}
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-slate-900 group-hover:text-[#1a73e8] transition-colors">
                  {tpl.title}
                </h3>
                <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">{tpl.subtitle}</p>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-[#1a73e8]">
                <span>{creatingType === tpl.type ? "Creating studio…" : `Start ${tpl.title}`}</span>
                <span className="group-hover:translate-x-1 transition-transform">→</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Saved Projects List */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-slate-900">Your Projects</h2>
          {data?.length > 0 && <span className="text-xs text-slate-500">{data.length} saved</span>}
        </div>
        <ErrorBox error={error} />
        {loading ? (
          <Spinner />
        ) : !data?.length ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-6 text-center text-sm text-slate-500">
            No saved projects yet — click <b>Image Project</b>, <b>Audio Project</b>, or <b>Pose Project</b> above to begin.
          </div>
        ) : (
          <div className="grid md:grid-cols-3 gap-4">
            {data.map((p) => {
              const [tLabel, tColor] = TYPE_BADGE[p.project_type || "image"] || ["Image", "indigo"];
              const unit = p.project_type === "audio" ? "clips" : p.project_type === "pose" ? "poses" : "images";
              return (
                <div key={p.id} className="tm-card p-4 cursor-pointer flex flex-col justify-between" onClick={() => open(p.id)}>
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-1.5">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <Badge color={tColor}>{tLabel}</Badge>
                    </div>
                    <div className="text-xs text-slate-500 mb-3 line-clamp-2">{p.description}</div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <div className="flex gap-1.5 flex-wrap">
                      <Badge>{p.classes} classes</Badge>
                      <Badge>{p.images} {unit}</Badge>
                      <Badge color="indigo">{p.versions} models</Badge>
                    </div>
                    <button
                      type="button"
                      title="Delete project"
                      onClick={(e) => delProj(e, p.id, p.name)}
                      className="text-xs text-slate-400 hover:text-red-600 px-1.5 py-0.5 rounded"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {m && (
        <Modal title="Create Custom Project" onClose={() => setM(false)}>
          <div className="mb-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Project Type</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                ["image", "Image", "Photos & Webcam"],
                ["audio", "Audio", "Mic & WAV/MP3"],
                ["pose", "Pose", "Body Landmarks"],
              ].map(([val, title, sub]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setF({ ...f, project_type: val })}
                  className={`p-2.5 rounded-xl border text-left text-xs ${f.project_type === val ? "border-[#1a73e8] bg-blue-50 text-blue-950" : "border-slate-200 hover:border-blue-300"}`}
                >
                  <div className="font-semibold">{title}</div>
                  <div className="text-[11px] text-slate-500">{sub}</div>
                </button>
              ))}
            </div>
          </div>
          <input className="inp mb-2" placeholder="Project name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <textarea className="inp mb-3" placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
          <button className="btn" disabled={!f.name.trim()} onClick={create}>Create Project</button>
        </Modal>
      )}
    </div>
  );
}

export function Overview({ pid, go, toast, back }) {
  const { data: p, error, loading, reload } = useLoad(() => api.project(pid), [pid]);
  const { data: v, reload: reloadVersions } = useLoad(() => api.versions(pid), [pid]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [showAdv, setShowAdv] = useState(false);
  const [cfg, setCfg] = useState({ epochs: 10, batch_size: 16, learning_rate: 0.001, augmentation: true, early_stopping: true, patience: 3, seed: 42, train_ratio: 0.7 });
  const [rid, setRid] = useState(null);
  const [st, setSt] = useState(null);

  useEffect(() => {
    if (!rid) return;
    const f = () => api.status(rid).then(setSt).catch((e) => toast(e.message, true));
    f();
    const i = setInterval(f, 1500);
    return () => clearInterval(i);
  }, [rid]);

  useEffect(() => {
    if (st && st.status !== "running") {
      setRid(null);
      if (st.status === "completed") {
        toast("Model trained! Ready for Live Preview.");
        reloadVersions();
      }
    }
  }, [st?.status]);

  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;

  const ptype = p.project_type || "image";
  const [tLabel, tColor] = TYPE_BADGE[ptype] || ["Image", "indigo"];
  const totalSamples = p.classes.reduce((a, c) => a + c.images.length, 0);
  const best = v?.length ? Math.max(...v.map((x) => x.accuracy)) : null;

  const run = async (fn, ok) => {
    try {
      await fn();
      if (ok) toast(ok);
      reload();
    } catch (e) {
      toast(e.message, true);
    }
  };

  const up = async (cid, files) => {
    setBusy(true);
    try {
      const r = await api.upload(cid, files);
      toast(`${r.saved} uploaded${r.errors.length ? `, ${r.errors.length} rejected: ${r.errors[0]}` : ""}`, r.errors.length > 0 && r.saved === 0);
      reload();
    } catch (e) {
      toast(e.message, true);
    }
    setBusy(false);
  };

  const startTrain = async () => {
    try {
      setSt(null);
      const r = await api.train(pid, cfg);
      setRid(r.run_id);
      toast("Training model…");
    } catch (e) {
      toast(e.message, true);
    }
  };

  const del = async () => {
    if (confirm("Delete this project and all its data?")) {
      await api.deleteProject(pid);
      toast("Project deleted");
      back();
    }
  };

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg font-bold text-slate-900">{p.name}</h1>
          <Badge color={tColor}>{tLabel} Studio</Badge>
          <span className="text-xs text-slate-500 hidden sm:inline">· {p.classes.length} classes · {totalSamples} samples</span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button className="btn2 text-xs" onClick={() => go("dataset")}>Full Dataset Editor</button>
          <button className="btn2 text-xs" onClick={() => go("health")}>Dataset Health</button>
          <button className="btn2 text-xs" onClick={() => go("eval")}>Evaluation</button>
          <button className="btn2 text-xs" onClick={() => go("live")}>Full Live Preview</button>
          <button className="btn2 text-xs text-red-600" onClick={del}>Delete</button>
        </div>
      </div>

      {/* Teachable Machine 3-Column Connected Studio */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* COLUMN 1: GATHER (Classes) */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">1. Gather Samples</span>
            <button
              type="button"
              className="text-xs font-semibold text-[#1a73e8] hover:underline"
              onClick={() => run(async () => { const r = await api.loadSample(pid); toast(`Loaded ${r.saved} sample items (${r.classes.join(", ")})`); }, null)}
            >
              + Load sample data
            </button>
          </div>

          {ptype === "image" ? (
            <>
              {p.classes.map((c) => (
                <div key={c.id} className="tm-card p-4" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); up(c.id, e.dataTransfer.files); }}>
                  <div className="flex justify-between items-center pb-2.5 mb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{c.name}</span>
                      <Badge color="indigo">{c.images.length} Samples</Badge>
                    </div>
                    <div className="flex gap-1.5 text-xs">
                      <button className="text-slate-500 hover:text-slate-900 px-1.5" onClick={() => { const n = prompt("Rename class", c.name); if (n) run(() => api.renameClass(c.id, n), "Renamed"); }}>Edit</button>
                      <button className="text-slate-400 hover:text-red-600 px-1" onClick={() => confirm(`Delete class ${c.name}?`) && run(() => api.deleteClass(c.id), "Deleted")}>✕</button>
                    </div>
                  </div>
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-blue-200 bg-blue-50/40 hover:bg-blue-50 rounded-xl p-3 text-center cursor-pointer transition-colors mb-2.5">
                    <span className="text-xs font-semibold text-[#1a73e8]">{busy ? "Uploading…" : "Upload Images or Drag & Drop"}</span>
                    <span className="text-[11px] text-slate-500">Add 5+ images per class</span>
                    <input type="file" multiple accept=".jpg,.jpeg,.png,.bmp,.webp" className="hidden" onChange={(e) => { up(c.id, e.target.files); e.target.value = ""; }} />
                  </label>
                  {c.images.length > 0 && (
                    <div className="grid grid-cols-6 gap-1.5 max-h-36 overflow-auto">
                      {c.images.map((i) => (
                        <div key={i.id} className="relative group">
                          <img src={imgUrl(i.id)} loading="lazy" className="aspect-square object-cover rounded-md border border-slate-200" />
                          <button className="absolute top-0 right-0 bg-red-600 text-white text-[10px] px-1 rounded hidden group-hover:block" onClick={() => run(() => api.deleteImage(i.id))}>✕</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-3 flex gap-2">
                <input className="inp" placeholder="Add a class (e.g. Class 1)" value={name} onChange={(e) => setName(e.target.value)} />
                <button className="btn whitespace-nowrap" disabled={!name.trim()} onClick={() => run(async () => { await api.addClass(pid, name); setName(""); }, "Class added")}>
                  + Add a class
                </button>
              </div>
            </>
          ) : (
            <div className="tm-card p-4 space-y-3">
              <p className="text-sm text-slate-600">
                Use the interactive <b>{ptype === "audio" ? "Mic & Audio Recorder" : "MediaPipe Pose Camera"}</b> to record samples into your classes, or click <b>+ Load sample data</b> above to auto-fill sample classes.
              </p>
              <div className="space-y-1.5">
                {p.classes.map((c) => (
                  <div key={c.id} className="flex justify-between items-center bg-slate-50 px-3 py-2 rounded-lg text-sm">
                    <span className="font-medium">{c.name}</span>
                    <Badge color="indigo">{c.images.length} samples</Badge>
                  </div>
                ))}
              </div>
              <button className="btn w-full" onClick={() => go("dataset")}>
                Open {ptype === "audio" ? "Audio Recorder" : "Pose Camera"} Studio →
              </button>
            </div>
          )}
        </div>

        {/* COLUMN 2: TRAIN */}
        <div className="lg:col-span-3 space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">2. Training</span>
          <div className="tm-card p-5 space-y-4">
            <div className="text-center">
              <div className="font-bold text-base text-slate-900">Training</div>
              <p className="text-xs text-slate-500 mt-0.5">
                {ptype === "pose" ? "Pose Keypoint MLP (33 landmarks)" : "MobileNetV2 Transfer Learning"}
              </p>
            </div>

            <button
              className="btn w-full py-3 text-sm font-semibold shadow-sm"
              disabled={st?.status === "running" || p.classes.length < 2}
              onClick={startTrain}
            >
              {st?.status === "running" ? `Training (${st.current_epoch}/${st.total_epochs})…` : "Train Model"}
            </button>

            {p.classes.length < 2 && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 text-center">
                Add at least 2 classes with 5+ samples each to enable training.
              </p>
            )}

            {st && (
              <div className="space-y-2 pt-1">
                <div className="flex justify-between text-xs font-medium">
                  <span>Status: <b className="capitalize">{st.status}</b></span>
                  <span>{st.current_epoch}/{st.total_epochs} epochs</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-2 bg-[#1a73e8] transition-all" style={{ width: `${(st.current_epoch / Math.max(1, st.total_epochs)) * 100}%` }} />
                </div>
                <ErrorBox error={st.error} />
              </div>
            )}

            <div className="border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowAdv(!showAdv)}
                className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <span>Advanced</span>
                <span>{showAdv ? "▲" : "▼"}</span>
              </button>
              {showAdv && (
                <div className="mt-3 space-y-2.5 text-xs">
                  <label className="block">
                    <span className="text-slate-600">Epochs</span>
                    <input className="inp mt-1" type="number" min="1" max="100" value={cfg.epochs} onChange={(e) => setCfg({ ...cfg, epochs: Number(e.target.value) })} />
                  </label>
                  <label className="block">
                    <span className="text-slate-600">Batch Size</span>
                    <select className="inp mt-1" value={cfg.batch_size} onChange={(e) => setCfg({ ...cfg, batch_size: Number(e.target.value) })}>
                      {[8, 16, 32, 64].map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-slate-600">Learning Rate</span>
                    <input className="inp mt-1" type="number" step="0.0001" value={cfg.learning_rate} onChange={(e) => setCfg({ ...cfg, learning_rate: Number(e.target.value) })} />
                  </label>
                  <button type="button" className="btn2 w-full text-xs mt-1" onClick={() => go("train")}>
                    Open Full Training Dashboard
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* COLUMN 3: PREVIEW & EXPORT */}
        <div className="lg:col-span-4 space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">3. Preview &amp; Export</span>
          <div className="tm-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-base text-slate-900">Preview</span>
              {v?.length > 0 && (
                <a className="btn2 text-xs" href={apiUrl(`/api/projects/${pid}/model-versions/${v[0].version}/export`)}>
                  Export Model (.keras)
                </a>
              )}
            </div>

            {!v?.length ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center space-y-2">
                <div className="text-sm font-medium text-slate-700">You must train a model on the left before you can preview it here.</div>
                <p className="text-xs text-slate-500">Once trained, live camera/mic predictions and confidence bars appear right here.</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                    <div className="text-[11px] text-emerald-700 font-medium">Latest Model</div>
                    <div className="text-lg font-bold text-emerald-900">v{v[0].version}</div>
                  </div>
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
                    <div className="text-[11px] text-blue-700 font-medium">Test Accuracy</div>
                    <div className="text-lg font-bold text-blue-900">{pct(best)}</div>
                  </div>
                </div>
                <button className="btn w-full py-2.5" onClick={() => go("live")}>
                  Launch Live {tLabel} Prediction →
                </button>
                <div className="flex gap-2">
                  <button className="btn2 flex-1 text-xs" onClick={() => go("eval")}>Confusion Matrix</button>
                  <button className="btn2 flex-1 text-xs" onClick={() => go("reports")}>PDF Report</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function Dataset({ pid, toast }) {
  const { data: p, error, loading, reload } = useLoad(() => api.project(pid), [pid]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  if (loading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;
  if (p.project_type === "audio") {
    return <AudioDatasetManager pid={pid} project={p} toast={toast} reload={reload} />;
  }
  if (p.project_type === "pose") {
    return <PoseDatasetManager pid={pid} project={p} toast={toast} reload={reload} />;
  }
  const run = async (fn, ok) => { try { await fn(); ok && toast(ok); reload(); } catch (e) { toast(e.message, true); } };
  const up = async (cid, files) => { setBusy(true); try { const r = await api.upload(cid, files); toast(`${r.saved} uploaded${r.errors.length ? `, ${r.errors.length} rejected: ${r.errors[0]}` : ""}`, r.errors.length > 0 && r.saved === 0); reload(); } catch (e) { toast(e.message, true); } setBusy(false); };
  return <div><h1 className="text-xl font-semibold mb-3">Dataset Manager</h1>
    <div className="flex gap-2 mb-4 max-w-2xl"><input className="inp" placeholder="New class name" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn" disabled={!name.trim()} onClick={() => run(async () => { await api.addClass(pid, name); setName(""); }, "Class added")}>Add class</button><button className="btn2 whitespace-nowrap" title="Synthetic shapes dataset bundled with the app" onClick={() => run(async () => { const r = await api.loadSample(pid); toast(`Loaded ${r.saved} sample images (${r.classes.join(", ")})`); }, null)}>Load sample dataset</button></div>
    {!p.classes.length && <Empty>Add at least two classes, then upload images.</Empty>}
    <div className="grid lg:grid-cols-2 gap-4">{p.classes.map((c) => <div key={c.id} className="card" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); up(c.id, e.dataTransfer.files); }}>
      <div className="flex justify-between items-center mb-2"><b>{c.name} <Badge>{c.images.length}</Badge></b><div className="flex gap-2 text-sm">
        <button className="btn2" onClick={() => { const n = prompt("Rename class", c.name); if (n) run(() => api.renameClass(c.id, n), "Renamed"); }}>Rename</button>
        <button className="btn2" onClick={() => confirm(`Delete class ${c.name}?`) && run(() => api.deleteClass(c.id), "Class deleted")}>Delete</button></div></div>
      <label className="block border-2 border-dashed rounded-lg p-3 text-center text-sm text-slate-500 cursor-pointer mb-2">{busy ? "Uploading…" : "Drop images here or click to upload"}
        <input type="file" multiple accept=".jpg,.jpeg,.png,.bmp,.webp" className="hidden" onChange={(e) => { up(c.id, e.target.files); e.target.value = ""; }} /></label>
      <div className="grid grid-cols-5 gap-1 max-h-60 overflow-auto">{c.images.map((i) => <div key={i.id} className="relative group"><img src={imgUrl(i.id)} loading="lazy" className="aspect-square object-cover rounded" />
        <button className="absolute top-0 right-0 bg-red-600 text-white text-xs px-1 rounded hidden group-hover:block" onClick={() => run(() => api.deleteImage(i.id))}>✕</button></div>)}</div></div>)}</div></div>;
}

export function Health({ pid }) {
  const hasPid = pid != null && pid !== "" && !Number.isNaN(Number(pid));
  const { data: h, error, loading } = useLoad(() => hasPid ? api.datasetHealth(pid) : Promise.resolve(null), [pid]); const { data: sp } = useLoad(() => hasPid ? api.split(pid, 0.7).catch(() => null) : Promise.resolve(null), [pid]);
  if (!hasPid) return <Empty>Select or create a project first.</Empty>;
  if (loading) return <Spinner />; if (error) return <ErrorBox error={error} />;
  const bar = Object.entries(h.per_class).map(([name, count]) => ({ name, count }));
  const isAudio = h.media_type === "audio";
  const isPose = h.media_type === "pose";
  return <div><h1 className="text-xl font-semibold mb-3">Dataset Health</h1>
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
      <Stat label="Health score" value={`${h.score}/100`} sub={h.grade} />
      <Stat label={isAudio ? "Audio clips" : isPose ? "Pose samples" : "Images"} value={h.total_images} />
      <Stat label="Balance ratio" value={h.balance} />
      <Stat label={isAudio ? "Avg duration" : isPose ? "Avg visibility" : "Avg size"} value={isAudio ? `${h.avg_duration ?? 0}s` : isPose ? pct(h.avg_visibility) : `${h.avg_width}×${h.avg_height}`} sub={`${h.avg_file_kb} KB`} />
      {sp && <Stat label="Split tr/val/test" value={`${sp.train}/${sp.val}/${sp.test}`} />}
    </div>
    <div className="grid md:grid-cols-2 gap-4"><div className="card"><b>Samples per class</b><ResponsiveContainer height={220}><BarChart data={bar}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#1a73e8" /></BarChart></ResponsiveContainer></div>
      <div className="card"><b>Findings</b><ul className="text-sm mt-2 space-y-1">{((isAudio || isPose) ? [["Missing / Invalid", h.invalid]] : [["Invalid", h.invalid], ["Very small", h.small], ["Blurry", h.blurry], ["Dark", h.dark], ["Bright", h.bright], ["Duplicate pairs", h.duplicates]]).map(([k, v]) => <li key={k} className="flex justify-between"><span>{k}</span><Badge color={v.length ? "amber" : "emerald"}>{v.length}</Badge></li>)}</ul>
        <b className="block mt-3">Recommendations</b><ul className="list-disc ml-5 text-sm">{h.recommendations.map((r, i) => <li key={i}>{r}</li>)}</ul></div></div></div>;
}

const Opt = (arr) => arr.map((x) => <option key={x}>{x}</option>);
export function Train({ pid, toast }) {
  const { data: proj } = useLoad(() => api.project(pid), [pid]);
  const [cfg, setCfg] = useState({ epochs: 5, batch_size: 16, learning_rate: 0.001, augmentation: true, early_stopping: true, patience: 3, seed: 42, train_ratio: 0.7 });
  const [pc, setPc] = useState(null); useEffect(() => { api.config().then((c) => { setPc(c); setCfg((x) => ({ ...x, ...c.defaults })); }).catch(() => {}); }, []);
  const fl = (k, arr) => arr.filter((p) => !pc?.demo_mode || !(pc[k === "epochs" ? "max_epochs" : "max_batch_size"]) || p <= pc[k === "epochs" ? "max_epochs" : "max_batch_size"]);
  const [rid, setRid] = useState(null); const [st, setSt] = useState(null);
  const set = (k, v) => setCfg({ ...cfg, [k]: v });
  useEffect(() => { if (!rid) return; const f = () => api.status(rid).then(setSt).catch((e) => toast(e.message, true)); f(); const i = setInterval(() => { f(); }, 1500); return () => clearInterval(i); }, [rid]);
  useEffect(() => { if (st && st.status !== "running") setRid(null); }, [st?.status]);
  const start = async () => { try { setSt(null); const r = await api.train(pid, cfg); setRid(r.run_id); toast("Training started"); } catch (e) { toast(e.message, true); } };
  const num = (k, presets) => <div><select className="inp mb-1" value={presets.includes(cfg[k]) ? cfg[k] : "custom"} onChange={(e) => e.target.value !== "custom" && set(k, Number(e.target.value))}>{Opt(presets)}<option value="custom">Custom…</option></select><input className="inp" type="number" step="any" value={cfg[k]} onChange={(e) => set(k, Number(e.target.value))} /></div>;
  const running = st?.status === "running";
  const isPose = proj?.project_type === "pose";
  return <div><h1 className="text-xl font-semibold mb-3">Training</h1>
    {pc && <div className={`mb-3 text-sm p-3 rounded-lg border ${pc.demo_mode ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-emerald-50 border-emerald-200 text-emerald-900"}`}><b>{pc.mode}</b> · {isPose ? "109 normalized pose keypoint features" : `input size ${pc.img_size}px`}. {pc.demo_mode ? `Free-tier CPU server: max ${pc.max_epochs} epochs, batch ≤ ${pc.max_batch_size}, ${pc.max_images} samples per project, one training run at a time. Data is temporary. For large-scale training run the project locally.` : "No demo limits: use larger epochs, batch sizes and datasets (CPU speed depends on your machine)."}</div>}
    <div className="card grid md:grid-cols-4 gap-3 mb-4">
      <label className="text-sm">Model<select className="inp" disabled><option>{isPose ? "Pose Keypoint MLP (33 landmarks)" : "MobileNetV2 (transfer learning)"}</option></select></label>
      <label className="text-sm">Epochs{num("epochs", fl("epochs", [5, 10, 25, 50, 100]))}</label><label className="text-sm">Batch size{num("batch_size", fl("batch_size", [16, 32, 64, 128, 256, 512]))}</label>
      <label className="text-sm">Learning rate{num("learning_rate", [0.1, 0.01, 0.001, 0.0001, 0.00001])}</label>
      <label className="text-sm">Patience<input className="inp" type="number" value={cfg.patience} onChange={(e) => set("patience", Number(e.target.value))} /></label>
      <label className="text-sm">Random seed<input className="inp" type="number" value={cfg.seed} onChange={(e) => set("seed", Number(e.target.value))} /></label>
      <label className="text-sm">Train ratio (rest split val/test)<input className="inp" type="number" step="0.05" min="0.5" max="0.9" value={cfg.train_ratio} onChange={(e) => set("train_ratio", Number(e.target.value))} /></label>
      <div className="text-sm space-y-1 pt-5"><label className="block"><input type="checkbox" checked={cfg.augmentation} onChange={(e) => set("augmentation", e.target.checked)} /> Augmentation</label><label className="block"><input type="checkbox" checked={cfg.early_stopping} onChange={(e) => set("early_stopping", e.target.checked)} /> Early stopping</label></div>
      <div className="md:col-span-4 flex gap-2"><button className="btn" disabled={running} onClick={start}>Start training</button>{running && <button className="btn2" onClick={() => api.cancel(rid).then(() => toast("Cancelling after current epoch"))}>Cancel</button>}</div></div>
    {st && <div><div className="card mb-4"><div className="flex justify-between"><b>Run #{st.id} <Badge color={st.status === "completed" ? "emerald" : st.status === "failed" ? "red" : "indigo"}>{st.status}</Badge></b><span className="text-sm">Epoch {st.current_epoch}/{st.total_epochs} · {fix(st.elapsed, 0)}s{st.eta != null && ` · ETA ${fix(st.eta, 0)}s`}</span></div>
      <div className="h-2 bg-slate-200 rounded mt-2"><div className="h-2 bg-[#1a73e8] rounded" style={{ width: `${(st.current_epoch / st.total_epochs) * 100}%` }} /></div><ErrorBox error={st.error} />
      {st.overfitting && <div className={`mt-3 text-sm p-2 rounded ${st.overfitting.overfitting ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>{st.overfitting.warnings.join(" ")}</div>}</div>
      <div className="grid md:grid-cols-2 gap-4">{[["Accuracy vs Epoch", "acc", "val_acc"], ["Loss vs Epoch", "loss", "val_loss"]].map(([t, a, b]) => <div key={t} className="card"><b>{t}</b><ResponsiveContainer height={240}><LineChart data={st.history}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="epoch" /><YAxis /><Tooltip /><Legend /><Line dataKey={a} name="train" stroke="#1a73e8" dot={false} /><Line dataKey={b} name="validation" stroke="#f59e0b" dot={false} /></LineChart></ResponsiveContainer></div>)}</div></div>}</div>;
}

export function Evaluation({ pid }) {
  const { data: v, error, loading } = useLoad(() => api.versions(pid), [pid]);
  if (loading) return <Spinner />; if (error) return <ErrorBox error={error} />; if (!v.length) return <Empty>No trained model yet. Train one first.</Empty>;
  const e = v[0].evaluation; const mx = Math.max(1, ...e.confusion_matrix.flat());
  return <div><h1 className="text-xl font-semibold mb-3">Model Evaluation <Badge color="indigo">v{v[0].version}</Badge></h1>
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4"><Stat label="Accuracy" value={pct(e.accuracy)} /><Stat label="Precision (weighted)" value={pct(e.precision)} /><Stat label="Recall (weighted)" value={pct(e.recall)} /><Stat label="F1 (weighted)" value={pct(e.f1)} /><Stat label="Test samples" value={e.test_samples} /></div>
    <div className="grid md:grid-cols-2 gap-4"><div className="card overflow-auto"><b>Confusion matrix (rows=actual, cols=predicted)</b><table className="mt-2 text-sm"><thead><tr><th></th>{e.classes.map((c) => <th key={c} className="px-2">{c}</th>)}</tr></thead><tbody>{e.confusion_matrix.map((r, i) => <tr key={i}><th className="pr-2 text-right">{e.classes[i]}</th>{r.map((c, j) => <td key={j} className="w-14 h-10 text-center border" style={{ background: `rgba(26,115,232,${c / mx})`, color: c / mx > 0.5 ? "#fff" : "#000" }}>{c}</td>)}</tr>)}</tbody></table></div>
      <div className="card overflow-auto"><b>Per-class metrics</b><table className="w-full text-sm mt-2"><thead><tr className="text-left"><th>Class</th><th>Precision</th><th>Recall</th><th>F1</th><th>Support</th></tr></thead><tbody>{e.per_class.map((c) => <tr key={c.class}><td>{c.class}</td><td>{fix(c.precision)}</td><td>{fix(c.recall)}</td><td>{fix(c.f1)}</td><td>{c.support}</td></tr>)}</tbody></table></div></div>
    <div className="card mt-4"><b>Classification report</b><pre className="text-xs mt-2 overflow-auto">{e.report}</pre></div></div>;
}

export function Live({ pid, toast }) {
  const { data: proj, loading: projLoading } = useLoad(() => api.project(pid), [pid]);
  const [res, setRes] = useState(null); const [img, setImg] = useState(null); const [cam, setCam] = useState(false); const vid = useRef(); const stream = useRef(); const timer = useRef(); const busy = useRef(false);
  const show = (r) => setRes(r); const fail = (e) => { toast(e.message, true); stop(); };
  const onFile = async (f) => { if (!f) return; setImg(URL.createObjectURL(f)); try { show(await api.predict(pid, f)); } catch (e) { toast(e.message, true); } };
  const grab = () => new Promise((ok) => { const c = document.createElement("canvas"); const v = vid.current; c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0); c.toBlob(ok, "image/jpeg", 0.9); });
  const start = async () => { try { stream.current = await navigator.mediaDevices.getUserMedia({ video: true }); vid.current.srcObject = stream.current; await vid.current.play(); setCam(true);
    timer.current = setInterval(async () => { if (busy.current) return; busy.current = true; try { show(await api.predict(pid, await grab())); } catch (e) { fail(e); } busy.current = false; }, 1000); } catch (e) { toast("Camera unavailable: " + e.message, true); } };
  const stop = () => { clearInterval(timer.current); stream.current?.getTracks().forEach((t) => t.stop()); setCam(false); };
  useEffect(() => stop, []);

  if (projLoading) return <Spinner />;
  if (proj?.project_type === "audio") {
    return <LiveAudioPredict pid={pid} toast={toast} />;
  }
  if (proj?.project_type === "pose") {
    return <LivePosePredict pid={pid} toast={toast} />;
  }

  const barColors = ["#e8710a", "#1a73e8", "#1e8e3e", "#9334e6"];
  const probs = res ? Object.entries(res.probabilities).map(([name, p]) => ({ name, p })).sort((a, b) => b.p - a.p) : [];
  return <div><h1 className="text-xl font-semibold mb-3">Live Prediction</h1><div className="grid md:grid-cols-2 gap-4"><div className="card"><b>Input</b>
    <video ref={vid} muted playsInline className={`w-full rounded-xl mt-2 ${cam ? "" : "hidden"}`} />{!cam && img && <img src={img} className="w-full rounded-xl mt-2" />}
    <div className="flex gap-2 mt-3"><button className="btn" onClick={start} disabled={cam}>Start Webcam</button><button className="btn2" onClick={stop} disabled={!cam}>Stop</button><label className="btn2 cursor-pointer">Upload Image<input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files[0])} /></label></div>
    <p className="text-xs text-slate-500 mt-2">Webcam frames are captured in the browser and classified every second.</p></div>
    <div className="card"><b>Output</b>{!res ? <p className="text-slate-500 mt-2 text-sm">Start webcam or upload an image to see live class confidence bars.</p> : <div className="mt-2"><div className="text-3xl font-bold text-[#1a73e8]">{res.predicted}</div><div className="text-slate-500 text-sm">Confidence {pct(res.confidence)} · model v{res.model_version}</div>
      <div className="mt-4 space-y-3">{probs.map((x, idx) => <div key={x.name}><div className="flex justify-between text-sm font-medium mb-1"><span>{x.name}</span><span>{pct(x.p)}</span></div><div className="h-3 bg-slate-100 rounded-full overflow-hidden"><div className="h-3 rounded-full transition-all" style={{ width: pct(x.p), backgroundColor: barColors[idx % barColors.length] }} /></div></div>)}</div></div>}</div></div></div>;
}

export function History({ pid }) {
  const { data, error, loading } = useLoad(() => api.experiments(pid), [pid]); const [key, setKey] = useState("accuracy"); const [q, setQ] = useState("");
  if (loading) return <Spinner />; if (error) return <ErrorBox error={error} />; if (!data.length) return <Empty>No completed experiments yet.</Empty>;
  const rows = data.filter((r) => !q || String(r.learning_rate).includes(q) || String(r.batch_size).includes(q) || String(r.epochs).includes(q)).sort((a, b) => (b[key] ?? 0) - (a[key] ?? 0)); const best = Math.max(...data.map((r) => r.accuracy));
  return <div><h1 className="text-xl font-semibold mb-3">Experiment History</h1><div className="flex gap-2 mb-3 max-w-md"><input className="inp" placeholder="Filter by epoch / batch / LR" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <div className="card overflow-auto"><table className="w-full text-sm"><thead><tr className="text-left">{[["version", "Model"], ["epochs", "Epoch"], ["batch_size", "Batch"], ["learning_rate", "LR"], ["accuracy", "Accuracy"], ["val_acc", "Val Acc"], ["loss", "Loss"], ["f1", "F1"], ["created_at", "Date"]].map(([k, l]) => <th key={k} className="cursor-pointer p-1" onClick={() => setKey(k)}>{l}{key === k && " ▼"}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.version} className={r.accuracy === best ? "bg-emerald-50 font-medium" : ""}><td className="p-1">v{r.version}{r.accuracy === best && " ★"}</td><td>{r.epochs}</td><td>{r.batch_size}</td><td>{r.learning_rate}</td><td>{pct(r.accuracy)}</td><td>{pct(r.val_acc)}</td><td>{fix(r.loss)}</td><td>{fix(r.f1)}</td><td>{r.created_at}</td></tr>)}</tbody></table></div></div>;
}

export function Versions({ pid }) {
  const { data, error, loading } = useLoad(() => api.versions(pid), [pid]); const [sel, setSel] = useState([]);
  if (loading) return <Spinner />; if (error) return <ErrorBox error={error} />; if (!data.length) return <Empty>No model versions yet.</Empty>;
  const cmp = data.filter((v) => sel.includes(v.version)).map((v) => ({ name: `v${v.version}`, Accuracy: v.accuracy, Precision: v.precision, Recall: v.recall, F1: v.f1 }));
  return <div><h1 className="text-xl font-semibold mb-3">Model Versions</h1><div className="card overflow-auto mb-4"><table className="w-full text-sm"><thead><tr className="text-left"><th>Compare</th><th>Version</th><th>Samples</th><th>Epochs</th><th>Batch</th><th>LR</th><th>Acc</th><th>F1</th><th>Date</th><th>Export</th></tr></thead>
    <tbody>{data.map((v) => <tr key={v.version}><td><input type="checkbox" checked={sel.includes(v.version)} onChange={(e) => setSel(e.target.checked ? [...sel, v.version] : sel.filter((x) => x !== v.version))} /></td><td>v{v.version}</td><td>{v.dataset.train + v.dataset.val + v.dataset.test}</td><td>{v.epochs}</td><td>{v.batch_size}</td><td>{v.learning_rate}</td><td>{pct(v.accuracy)}</td><td>{fix(v.f1)}</td><td>{v.created_at}</td><td><a className="text-[#1a73e8] underline" href={apiUrl(`/api/projects/${pid}/model-versions/${v.version}/export`)}>.keras</a></td></tr>)}</tbody></table></div>
    {cmp.length > 1 && <div className="card"><b>Comparison</b><ResponsiveContainer height={260}><BarChart data={cmp}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis domain={[0, 1]} /><Tooltip /><Legend />{["Accuracy", "Precision", "Recall", "F1"].map((k, i) => <Bar key={k} dataKey={k} fill={["#1a73e8", "#10b981", "#f59e0b", "#ef4444"][i]} />)}</BarChart></ResponsiveContainer></div>}</div>;
}

export function Excel({ toast }) {
  const [eid, setEid] = useState(null); const [d, setD] = useState(null); const [f, setF] = useState({}); const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const fetchView = (id, flt) => { const qs = new URLSearchParams(Object.entries(flt).filter(([, v]) => v !== "" && v != null)).toString(); return api.excelGet(id, qs).then(setD).catch((e) => setErr(e.message)); };
  useEffect(() => { api.excelLatest().then((r) => { if (r.experiment_id) { setEid(r.experiment_id); fetchView(r.experiment_id, {}); } }).catch(() => {}); }, []);
  const up = async (file) => { setBusy(true); setErr(null); try { const r = await api.excelUpload(file); setEid(r.experiment_id); setF({}); setD(r); toast("Workbook analysed"); } catch (e) { setErr(e.message); } setBusy(false); };
  const chg = (k, v) => { const n = { ...f, [k]: v }; setF(n); fetchView(eid, n); };
  const S = d?.summary; const C = d?.charts;
  const line = (t, data, xl, ds = "y", color = "#1a73e8") => <div className="card" key={t}><b>{t}</b><ResponsiveContainer height={220}><LineChart data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="x" scale="point" type="category" /><YAxis /><Tooltip /><Line dataKey={ds} stroke={color} /></LineChart></ResponsiveContainer></div>;
  const R = (r) => r && `Sheet ${r.sheet} · sample ${r.sample} · epoch ${r.epoch} · batch ${r.batch_size} · LR ${r.learning_rate} · test acc ${r.test_acc}`;
  return <div><h1 className="text-xl font-semibold mb-3">Excel Experiment Analyzer</h1><ErrorBox error={err} />
    <label className="btn cursor-pointer inline-block mb-4">{busy ? "Analysing…" : "Upload .xlsx workbook"}<input type="file" accept=".xlsx" className="hidden" onChange={(e) => e.target.files[0] && up(e.target.files[0])} /></label>
    {!d ? <Empty>Upload an experiment workbook (sheets with Sample / Epoch / Batch Size / Learning Rate / Accuracy columns).</Empty> : <div className="space-y-4">
      {d.warnings.map((w) => <ErrorBox key={w} error={w} />)}
      <div className="card grid md:grid-cols-4 gap-2">{["sample", "epoch", "batch_size", "learning_rate"].map((k) => <label key={k} className="text-sm">{k.replace("_", " ")}<select className="inp" value={f[k] ?? ""} onChange={(e) => chg(k, e.target.value)}><option value="">All</option>{d.options[k].map((x) => <option key={x}>{x}</option>)}</select></label>)}</div>
      {!S ? <Empty>No rows match these filters.</Empty> : <>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3"><Stat label="Experiments" value={S.count} /><Stat label="Avg accuracy" value={fix(S.avg_acc)} /><Stat label="Avg test accuracy" value={fix(S.avg_test_acc)} /><Stat label="Avg loss" value={fix(S.avg_loss)} />
          <Stat label="Best learning rate" value={S.best_learning_rate?.value} sub={`avg test acc ${fix(S.best_learning_rate?.avg_test_acc)}`} /><Stat label="Best batch size" value={S.best_batch_size?.value} sub={`avg ${fix(S.best_batch_size?.avg_test_acc)}`} /><Stat label="Best epoch" value={S.best_epoch?.value} sub={`avg ${fix(S.best_epoch?.avg_test_acc)}`} /><Stat label="Rows flagged 'Overfitting'" value={S.flagged_rows} /></div>
        <div className="grid md:grid-cols-2 gap-3"><div className="card text-sm"><b>Best experiment</b><p>{R(S.best)}</p></div><div className="card text-sm"><b>Worst experiment</b><p>{R(S.worst)}</p></div></div>
        <div className="grid md:grid-cols-2 gap-4">{line("Sample Size vs Accuracy", C.sample_vs_acc)}{line("Epoch vs Accuracy", C.epoch_vs_acc)}{line("Batch Size vs Accuracy", C.batch_vs_acc)}{line("Learning Rate vs Accuracy", C.lr_vs_acc)}{line("Epoch vs Loss", C.epoch_vs_loss, 0, "y", "#ef4444")}{line("Learning Rate vs Loss", C.lr_vs_loss, 0, "y", "#ef4444")}{line("Sample Size vs Different Image Accuracy (%)", C.sample_vs_different, 0, "y", "#10b981")}
          <div className="card"><b>Original vs Different Image Accuracy (range midpoints, %)</b><ResponsiveContainer height={220}><ScatterChart><CartesianGrid /><XAxis dataKey="original" name="Original" type="number" /><YAxis dataKey="different" name="Different" type="number" /><Tooltip /><Scatter data={C.original_vs_different} fill="#f59e0b" /></ScatterChart></ResponsiveContainer></div></div>
        {S.repeated_runs_with_variation.length > 0 && <div className="card text-sm"><b>Experimental variation</b><p>Identical settings with differing test accuracy:</p><ul className="list-disc ml-5">{S.repeated_runs_with_variation.slice(0, 10).map((v, i) => <li key={i}>sample {v.sample}, epoch {v.epoch}, batch {v.batch_size}, LR {v.learning_rate}: {v.min}–{v.max} over {v.runs} runs</li>)}</ul></div>}
        <div className="card overflow-auto max-h-96"><table className="w-full text-xs"><thead className="sticky top-0 bg-white"><tr className="text-left">{["sheet", "sample", "epoch", "batch_size", "learning_rate", "acc", "test_acc", "loss", "test_loss", "original_min", "original_max", "different_min", "different_max", "original_flag"].map((h) => <th key={h} className="p-1">{h}</th>)}</tr></thead>
          <tbody>{d.rows.slice(0, 500).map((r, i) => <tr key={i} className="border-t">{["sheet", "sample", "epoch", "batch_size", "learning_rate", "acc", "test_acc", "loss", "test_loss", "original_min", "original_max", "different_min", "different_max", "original_flag"].map((h) => <td key={h} className="p-1">{r[h] ?? ""}</td>)}</tr>)}</tbody></table></div></>}
      <div className="card"><b>Notes from workbook (original text)</b>{d.notes.length ? <ol className="list-decimal ml-5 text-sm space-y-1 mt-2">{d.notes.map((n, i) => <li key={i}>{n}</li>)}</ol> : <p className="text-sm text-slate-500">No Note sheet found.</p>}</div></div>}</div>;
}

export function Reports({ pid }) { return <div><h1 className="text-xl font-semibold mb-3">Project Report</h1><p className="text-sm text-slate-500 mb-2">Print-friendly HTML report (use the Print button inside, then “Save as PDF”).</p><a className="btn inline-block mb-3" target="_blank" href={apiUrl(`/api/projects/${pid}/report`)}>Open in new tab</a><iframe title="report" src={apiUrl(`/api/projects/${pid}/report`)} className="w-full h-[70vh] card" /></div>; }

export function About() { return <div className="card max-w-2xl"><h1 className="text-xl font-semibold mb-2">Smart ML Studio</h1><p className="text-sm">No-Code Machine Learning Platform supporting Image, Audio, and Pose classification with dataset quality analysis, hyperparameter control, evaluation, versioning and an Excel experiment analyzer.</p><p className="text-sm mt-2">Stack: React, Vite, Tailwind, Recharts · FastAPI · TensorFlow/Keras (MobileNetV2 & Pose Keypoint MLP) · MediaPipe · SQLite. Storage: <code>storage/projects/&lt;id&gt;/</code>. Database: <code>data/smartml.db</code> (created automatically). Backend API docs (when reachable): <a className="underline text-[#1a73e8]" href={apiUrl("/docs")}>/docs</a>.</p></div>; }
