import json, cv2, numpy as np
from .dataset import class_images
from .storage import class_dir

def _dhash(g):
    s = cv2.resize(g, (9, 8)); return (s[:, 1:] > s[:, :-1]).flatten()

def _analyze_pose(pid, classes, per, total):
    res = {"total_images": total, "total_samples": total, "media_type": "pose", "per_class": per, "classes": len(classes),
           "invalid": [], "small": [], "blurry": [], "dark": [], "bright": [], "duplicates": []}
    if total == 0:
        res.update(score=0, recommendations=["Pose dataset is empty. Add at least 2 classes (e.g. Standing, Sitting) with 15+ captured poses each."], balance=None, avg_file_kb=0, avg_width=33, avg_height=109, avg_visibility=0)
        return res
    vis_list, sz = [], []
    for c in classes:
        for i in c["images"]:
            p = class_dir(pid, c["id"]) / i["filename"]; tag = f"{c['name']}/{i['filename']}"
            if not p.exists():
                res["invalid"].append(tag); continue
            sz.append(i["size_bytes"] or 0)
            try:
                lms = json.loads(i.get("landmarks_json") or "[]")
                if lms:
                    vis_list.append(float(np.mean([float(x.get("visibility", 1.0)) for x in lms])))
            except Exception:
                res["invalid"].append(tag)
    counts = list(per.values()); bal = min(counts) / max(counts) if max(counts) else 0
    avg_vis = round(float(np.mean(vis_list)), 3) if vis_list else 0.95
    res.update(balance=round(bal, 3), avg_file_kb=round(np.mean(sz) / 1024, 1) if sz else 0,
               avg_width=33, avg_height=109, avg_visibility=avg_vis)
    rec = []; score = 100.0
    if len(classes) < 2:
        score -= 40; rec.append("Add at least a second pose class; classification needs 2+ classes.")
    if min(counts) < 15:
        score -= 20; rec.append(f"Smallest class has {min(counts)} poses; capture 15–30+ samples per pose for reliable generalization.")
    if bal < 0.6:
        score -= 15 * (1 - bal); rec.append(f"Pose classes are imbalanced (ratio {bal:.2f}); record more samples for the smallest class.")
    if avg_vis < 0.65:
        score -= 15; rec.append(f"Average landmark visibility is low ({avg_vis:.2f}); ensure good lighting and full upper-body framing.")
    if res["invalid"]:
        score -= 30; rec.append(f"{len(res['invalid'])} pose sample(s) unreadable or missing.")
    res["score"] = int(max(0, min(100, round(score))))
    res["recommendations"] = rec or ["Pose dataset looks healthy and ready for keypoint training."]
    res["grade"] = "Good" if res["score"] >= 80 else "Fair" if res["score"] >= 60 else "Poor"
    return res

def _analyze_audio(pid, classes, per, total):
    res = {"total_images": total, "total_samples": total, "media_type": "audio", "per_class": per, "classes": len(classes),
           "invalid": [], "small": [], "blurry": [], "dark": [], "bright": [], "duplicates": []}
    if total == 0:
        res.update(score=0, recommendations=["Audio dataset is empty. Add at least 2 classes with 10+ audio clips each."], balance=None, avg_file_kb=0, avg_width=0, avg_height=0, avg_duration=0)
        return res
    durations, sz, srs = [], [], []
    for c in classes:
        for i in c["images"]:
            p = class_dir(pid, c["id"]) / i["filename"]; tag = f"{c['name']}/{i['filename']}"
            if not p.exists():
                res["invalid"].append(tag); continue
            sz.append(i["size_bytes"] or 0)
            if i.get("duration_sec"): durations.append(float(i["duration_sec"]))
            if i.get("sample_rate"): srs.append(int(i["sample_rate"]))
    counts = list(per.values()); bal = min(counts) / max(counts) if max(counts) else 0
    avg_dur = round(float(np.mean(durations)), 2) if durations else 0
    avg_sr = int(np.mean(srs)) if srs else 16000
    res.update(balance=round(bal, 3), avg_file_kb=round(np.mean(sz) / 1024, 1) if sz else 0,
               avg_width=avg_sr, avg_height=avg_dur, avg_duration=avg_dur, avg_sample_rate=avg_sr)
    rec = []; score = 100.0
    if len(classes) < 2:
        score -= 40; rec.append("Add at least a second class; classification needs 2+ classes.")
    if min(counts) < 10:
        score -= 20; rec.append(f"Smallest class has {min(counts)} audio clips; aim for 10–20+ recordings per class.")
    if bal < 0.6:
        score -= 15 * (1 - bal); rec.append(f"Classes are imbalanced (ratio {bal:.2f}); record or upload more clips for the smallest class.")
    if res["invalid"]:
        score -= 30; rec.append(f"{len(res['invalid'])} audio file(s) missing or unreadable.")
    res["score"] = int(max(0, min(100, round(score))))
    res["recommendations"] = rec or ["Audio dataset looks healthy and ready for spectrogram training."]
    res["grade"] = "Good" if res["score"] >= 80 else "Fair" if res["score"] >= 60 else "Poor"
    return res

def analyze(pid):
    classes = class_images(pid)
    per = {c["name"]: len(c["images"]) for c in classes}
    total = sum(per.values())
    if any(i.get("media_type") == "pose" for c in classes for i in c["images"]):
        return _analyze_pose(pid, classes, per, total)
    if any(i.get("media_type") == "audio" for c in classes for i in c["images"]):
        return _analyze_audio(pid, classes, per, total)

    res = {"total_images": total, "media_type": "image", "per_class": per, "classes": len(classes), "invalid": [], "small": [], "blurry": [], "dark": [], "bright": [], "duplicates": []}
    if total == 0: res.update(score=0, recommendations=["Dataset is empty. Add at least 2 classes with 20+ images each."], balance=None, avg_file_kb=0, avg_width=0, avg_height=0); return res
    hashes, w, h, sz = [], [], [], []
    for c in classes:
        for i in c["images"]:
            p = class_dir(pid, c["id"]) / i["filename"]; tag = f"{c['name']}/{i['filename']}"
            img = cv2.imread(str(p))
            if img is None: res["invalid"].append(tag); continue
            hh, ww = img.shape[:2]; w.append(ww); h.append(hh); sz.append(i["size_bytes"] or 0)
            if min(hh, ww) < 64: res["small"].append(tag)
            g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            if cv2.Laplacian(g, cv2.CV_64F).var() < 50: res["blurry"].append(tag)
            m = float(g.mean())
            if m < 40: res["dark"].append(tag)
            elif m > 215: res["bright"].append(tag)
            hashes.append((tag, _dhash(g)))
    for a in range(len(hashes)):
        for b in range(a + 1, len(hashes)):
            if int((hashes[a][1] != hashes[b][1]).sum()) <= 4: res["duplicates"].append([hashes[a][0], hashes[b][0]])
    counts = list(per.values()); bal = min(counts) / max(counts) if max(counts) else 0
    res.update(balance=round(bal, 3), avg_file_kb=round(np.mean(sz) / 1024, 1) if sz else 0,
               avg_width=int(np.mean(w)) if w else 0, avg_height=int(np.mean(h)) if h else 0)
    n = max(total, 1); rec = []; score = 100.0
    if len(classes) < 2: score -= 40; rec.append("Add at least a second class; classification needs 2+ classes.")
    if min(counts) < 20: score -= 20; rec.append(f"Smallest class has {min(counts)} images; aim for 20+ per class (50+ is better).")
    if bal < 0.6: score -= 15 * (1 - bal); rec.append(f"Classes are imbalanced (ratio {bal:.2f}); add images to the smallest class.")
    for key, pen, msg in (("invalid", 30, "unreadable"), ("small", 15, "very small (<64px)"), ("blurry", 15, "blurry"), ("dark", 10, "too dark"), ("bright", 10, "over-exposed")):
        frac = len(res[key]) / n
        if res[key]: score -= pen * min(1, frac * 4); rec.append(f"{len(res[key])} image(s) are {msg}; review or delete them.")
    if res["duplicates"]: score -= 10 * min(1, len(res["duplicates"]) / n * 4); rec.append(f"{len(res['duplicates'])} duplicate/near-duplicate pair(s) found; duplicates can leak between train and test and inflate accuracy.")
    res["score"] = int(max(0, min(100, round(score)))); res["recommendations"] = rec or ["Dataset looks healthy."]
    res["grade"] = "Good" if res["score"] >= 80 else "Fair" if res["score"] >= 60 else "Poor"
    return res
