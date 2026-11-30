"""Modular Pose Classification service: 33-landmark normalization, joint angle features, and storage."""
import json, uuid, math, random
from pathlib import Path
import numpy as np
from .. import db
from .storage import safe_name, class_dir

NUM_LANDMARKS = 33
RAW_DIM = NUM_LANDMARKS * 4   # x, y, z, visibility
FEATURE_DIM = NUM_LANDMARKS * 3 + 10  # normalized (x, y, visibility) + 10 biomechanical joint angles


def _angle_2d(a, b, c) -> float:
    """Compute angle (in radians, normalized to [0, 1]) at vertex b formed by points a-b-c."""
    ba = (a[0] - b[0], a[1] - b[1])
    bc = (c[0] - b[0], c[1] - b[1])
    norm = math.hypot(*ba) * math.hypot(*bc)
    if norm < 1e-6:
        return 0.0
    cos_v = max(-1.0, min(1.0, (ba[0] * bc[0] + ba[1] * bc[1]) / norm))
    return math.acos(cos_v) / math.pi


def extract_pose_features(landmarks: list[dict]) -> np.ndarray:
    """
    Convert 33 MediaPipe Pose landmarks [{x, y, z, visibility}, ...] into a translation-
    and scale-invariant 109-element float32 feature vector.
    """
    if not isinstance(landmarks, list) or len(landmarks) < NUM_LANDMARKS:
        raise ValueError(f"Expected {NUM_LANDMARKS} pose landmarks, received {len(landmarks) if isinstance(landmarks, list) else 0}")

    pts = np.zeros((NUM_LANDMARKS, 4), dtype=np.float32)
    for idx in range(NUM_LANDMARKS):
        lm = landmarks[idx] or {}
        pts[idx, 0] = float(lm.get("x", 0.0))
        pts[idx, 1] = float(lm.get("y", 0.0))
        pts[idx, 2] = float(lm.get("z", 0.0))
        pts[idx, 3] = float(lm.get("visibility", 1.0))

    # Check mean visibility so empty/occluded frames are rejected
    mean_vis = float(np.mean(pts[:, 3]))
    if mean_vis < 0.2:
        raise ValueError("Pose landmarks have too low visibility; ensure full upper body is visible in frame")

    # Center around mid-hip (landmarks 23 & 24)
    mid_hip = (pts[23, :2] + pts[24, :2]) / 2.0
    mid_shoulder = (pts[11, :2] + pts[12, :2]) / 2.0
    torso_scale = float(np.linalg.norm(mid_shoulder - mid_hip))
    if torso_scale < 1e-3:
        torso_scale = float(np.linalg.norm(pts[11, :2] - pts[12, :2])) or 0.25

    norm_xy = (pts[:, :2] - mid_hip) / torso_scale
    vis = pts[:, 3:4]
    coord_feats = np.concatenate([norm_xy, vis], axis=1).flatten()  # 33 * 3 = 99

    # 10 key joint angles (elbows, shoulders, hips, knees, torso lean)
    p = pts[:, :2]
    angles = np.array([
        _angle_2d(p[11], p[13], p[15]),  # left elbow
        _angle_2d(p[12], p[14], p[16]),  # right elbow
        _angle_2d(p[23], p[11], p[13]),  # left shoulder
        _angle_2d(p[24], p[12], p[14]),  # right shoulder
        _angle_2d(p[11], p[23], p[25]),  # left hip
        _angle_2d(p[12], p[24], p[26]),  # right hip
        _angle_2d(p[23], p[25], p[27]),  # left knee
        _angle_2d(p[24], p[26], p[28]),  # right knee
        _angle_2d(p[15], p[11], p[12]),  # left wrist-shoulder-shoulder
        _angle_2d(p[16], p[12], p[11]),  # right wrist-shoulder-shoulder
    ], dtype=np.float32)

    return np.concatenate([coord_feats, angles]).astype(np.float32)


def save_pose_sample(pid: int, cid: int, landmarks: list[dict], label_hint: str = "pose") -> int:
    """Validate landmarks, compute features, store JSON sample on disk, and register in DB."""
    feats = extract_pose_features(landmarks)
    clean_landmarks = [
        {
            "x": round(float(lm.get("x", 0.0)), 5),
            "y": round(float(lm.get("y", 0.0)), 5),
            "z": round(float(lm.get("z", 0.0)), 5),
            "visibility": round(float(lm.get("visibility", 1.0)), 4),
        }
        for lm in landmarks[:NUM_LANDMARKS]
    ]
    payload = json.dumps({"landmarks": clean_landmarks, "features": feats.tolist()})
    raw_bytes = payload.encode("utf-8")
    stored = f"{uuid.uuid4().hex[:8]}_{safe_name(label_hint, 'pose')}.json"
    (class_dir(pid, cid) / stored).write_bytes(raw_bytes)
    return db.ex(
        """INSERT INTO images(class_id, filename, width, height, size_bytes, media_type, landmarks_json)
           VALUES(?, ?, ?, 1, ?, 'pose', ?)""",
        (cid, stored, FEATURE_DIM, len(raw_bytes), json.dumps(clean_landmarks)),
    )


def load_pose_array(path: Path) -> np.ndarray:
    """Load a stored pose JSON sample into its 109-element float32 feature vector."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if "features" in data and len(data["features"]) == FEATURE_DIM:
        return np.asarray(data["features"], dtype=np.float32)
    return extract_pose_features(data["landmarks"])


def synthetic_landmarks(pose_name: str, rng: random.Random) -> list[dict]:
    """Generate realistic 33-point MediaPipe landmarks for sample pose dataset seeding."""
    pts = [[0.5, 0.5, 0.0, 0.99] for _ in range(NUM_LANDMARKS)]
    jitter = lambda s=0.015: rng.uniform(-s, s)

    # Head & shoulders
    pts[0] = [0.5 + jitter(), 0.20 + jitter(), 0.0, 0.99]   # nose
    pts[11] = [0.42 + jitter(), 0.34 + jitter(), 0.0, 0.99]  # left shoulder
    pts[12] = [0.58 + jitter(), 0.34 + jitter(), 0.0, 0.99]  # right shoulder

    if pose_name == "hands_up":
        pts[13] = [0.36 + jitter(), 0.22 + jitter(), 0.0, 0.98]  # left elbow up
        pts[14] = [0.64 + jitter(), 0.22 + jitter(), 0.0, 0.98]  # right elbow up
        pts[15] = [0.38 + jitter(), 0.10 + jitter(), 0.0, 0.98]  # left wrist up
        pts[16] = [0.62 + jitter(), 0.10 + jitter(), 0.0, 0.98]  # right wrist up
        pts[23] = [0.44 + jitter(), 0.56 + jitter(), 0.0, 0.99]
        pts[24] = [0.56 + jitter(), 0.56 + jitter(), 0.0, 0.99]
        pts[25] = [0.44 + jitter(), 0.74 + jitter(), 0.0, 0.98]
        pts[26] = [0.56 + jitter(), 0.74 + jitter(), 0.0, 0.98]
        pts[27] = [0.44 + jitter(), 0.92 + jitter(), 0.0, 0.97]
        pts[28] = [0.56 + jitter(), 0.92 + jitter(), 0.0, 0.97]
    elif pose_name == "sitting":
        pts[13] = [0.39 + jitter(), 0.46 + jitter(), 0.0, 0.98]
        pts[14] = [0.61 + jitter(), 0.46 + jitter(), 0.0, 0.98]
        pts[15] = [0.43 + jitter(), 0.56 + jitter(), 0.0, 0.98]
        pts[16] = [0.57 + jitter(), 0.56 + jitter(), 0.0, 0.98]
        pts[23] = [0.44 + jitter(), 0.58 + jitter(), 0.0, 0.99]
        pts[24] = [0.56 + jitter(), 0.58 + jitter(), 0.0, 0.99]
        pts[25] = [0.36 + jitter(), 0.60 + jitter(), 0.0, 0.98]  # knees bent forward
        pts[26] = [0.64 + jitter(), 0.60 + jitter(), 0.0, 0.98]
        pts[27] = [0.36 + jitter(), 0.82 + jitter(), 0.0, 0.97]
        pts[28] = [0.64 + jitter(), 0.82 + jitter(), 0.0, 0.97]
    else:  # standing
        pts[13] = [0.38 + jitter(), 0.47 + jitter(), 0.0, 0.98]
        pts[14] = [0.62 + jitter(), 0.47 + jitter(), 0.0, 0.98]
        pts[15] = [0.37 + jitter(), 0.60 + jitter(), 0.0, 0.98]
        pts[16] = [0.63 + jitter(), 0.60 + jitter(), 0.0, 0.98]
        pts[23] = [0.44 + jitter(), 0.56 + jitter(), 0.0, 0.99]
        pts[24] = [0.56 + jitter(), 0.56 + jitter(), 0.0, 0.99]
        pts[25] = [0.44 + jitter(), 0.74 + jitter(), 0.0, 0.98]
        pts[26] = [0.56 + jitter(), 0.74 + jitter(), 0.0, 0.98]
        pts[27] = [0.44 + jitter(), 0.92 + jitter(), 0.0, 0.97]
        pts[28] = [0.56 + jitter(), 0.92 + jitter(), 0.0, 0.97]

    return [{"x": x, "y": y, "z": z, "visibility": v} for x, y, z, v in pts]