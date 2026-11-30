"""Modular audio processing: WAV/MP3 decoding, duration/RMS validation, waveform & spectrogram generation."""
import io, wave, uuid
from pathlib import Path
import numpy as np
from PIL import Image
from ..config import IMG_SIZE, MAX_FILE_MB
from .storage import safe_name, class_dir
from .. import db

ALLOWED_AUDIO_EXT = {".wav", ".mp3", ".ogg", ".webm"}
MIN_DURATION_SEC = 0.3
MAX_DURATION_SEC = 15.0
TARGET_SR = 16000


def decode_audio(data: bytes, filename: str = "audio.wav") -> tuple[np.ndarray, int]:
    """Decode WAV (via stdlib wave) or MP3/OGG (via soundfile if installed) into mono float32 [-1, 1] + sample_rate."""
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_AUDIO_EXT:
        raise ValueError(f"'{safe_name(filename)}': unsupported audio type '{ext}'. Allowed: {sorted(ALLOWED_AUDIO_EXT)}")
    if len(data) > MAX_FILE_MB * 1024 * 1024:
        raise ValueError(f"'{safe_name(filename)}': larger than {MAX_FILE_MB} MB")

    # 1. Try standard library WAV first (zero external dependencies)
    if ext == ".wav" or data[:4] == b"RIFF":
        try:
            with wave.open(io.BytesIO(data), "rb") as wf:
                n_channels = wf.getnchannels()
                sampwidth = wf.getsampwidth()
                sr = wf.getframerate()
                n_frames = wf.getnframes()
                raw = wf.readframes(n_frames)
            if sampwidth == 1:
                arr = (np.frombuffer(raw, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
            elif sampwidth == 2:
                arr = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
            elif sampwidth == 4:
                arr = np.frombuffer(raw, dtype=np.int32).astype(np.float32) / 2147483648.0
            else:
                raise ValueError(f"Unsupported WAV bit depth: {sampwidth * 8}-bit")
            if n_channels > 1:
                arr = arr.reshape(-1, n_channels).mean(axis=1)
            return arr, int(sr)
        except wave.Error:
            pass

    # 2. Fallback to soundfile (libsndfile supports MP3/FLAC/OGG) if installed
    try:
        import soundfile as sf
        arr, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=False)
        if arr.ndim > 1:
            arr = arr.mean(axis=1)
        return arr, int(sr)
    except ImportError:
        raise ValueError(
            f"'{safe_name(filename)}': server-side MP3/OGG requires 'soundfile' package, or upload via the web UI (which auto-converts to WAV)."
        )
    except Exception as e:
        raise ValueError(f"'{safe_name(filename)}': unreadable or corrupted audio ({e})")


def _resample(y: np.ndarray, orig_sr: int, target_sr: int = TARGET_SR) -> np.ndarray:
    if orig_sr == target_sr or len(y) == 0:
        return y
    duration = len(y) / float(orig_sr)
    target_len = max(1, int(round(duration * target_sr)))
    x_old = np.linspace(0.0, 1.0, len(y), endpoint=False)
    x_new = np.linspace(0.0, 1.0, target_len, endpoint=False)
    return np.interp(x_new, x_old, y).astype(np.float32)


def validate_audio(data: bytes, filename: str = "audio.wav") -> dict:
    """Validate audio clip and return metadata + resampled 16kHz mono float array."""
    y, sr = decode_audio(data, filename)
    if sr <= 0 or len(y) == 0:
        raise ValueError(f"'{safe_name(filename)}': empty audio stream")
    duration = len(y) / float(sr)
    if duration < MIN_DURATION_SEC:
        raise ValueError(f"'{safe_name(filename)}': duration {duration:.2f}s is shorter than minimum {MIN_DURATION_SEC}s")
    if duration > MAX_DURATION_SEC:
        raise ValueError(f"'{safe_name(filename)}': duration {duration:.2f}s exceeds maximum {MAX_DURATION_SEC}s")
    rms = float(np.sqrt(np.mean(np.square(y))))
    if rms < 1e-4:
        raise ValueError(f"'{safe_name(filename)}': audio appears completely silent")
    y_16k = _resample(y, sr, TARGET_SR)
    return {"samples": y_16k, "sample_rate": sr, "duration": round(duration, 3), "rms": round(rms, 5)}


def compute_spectrogram_rgb(y: np.ndarray, size: int = IMG_SIZE) -> np.ndarray:
    """Compute a normalized Log-Mel-like STFT spectrogram and render as a 3-channel RGB float32 array [0..255]."""
    # Normalize amplitude
    peak = float(np.max(np.abs(y))) if len(y) else 1.0
    if peak > 1e-6:
        y = y / peak

    n_fft = 512
    hop = max(1, len(y) // size)
    if len(y) < n_fft:
        y = np.pad(y, (0, n_fft - len(y)))

    win = np.hanning(n_fft).astype(np.float32)
    frames = []
    for start in range(0, len(y) - n_fft + 1, hop):
        seg = y[start : start + n_fft] * win
        mag = np.abs(np.fft.rfft(seg))
        frames.append(mag)
    if not frames:
        frames.append(np.abs(np.fft.rfft(y[:n_fft] * win)))

    spec = np.stack(frames, axis=1)  # (freq_bins, time_frames)
    # Log-scale compression (dB-like)
    log_spec = np.log1p(spec * 20.0)
    # Apply pseudo-Mel frequency warping (emphasize lower/speech frequencies)
    n_bins = log_spec.shape[0]
    mel_idx = np.geomspace(1, n_bins, num=size).astype(int) - 1
    log_spec = log_spec[mel_idx, :]

    # Normalize to [0, 1]
    lo, hi = float(log_spec.min()), float(log_spec.max())
    norm = (log_spec - lo) / (hi - lo + 1e-6)
    norm = np.flipud(norm)  # low frequencies at bottom

    # Resize to (size, size) using PIL bilinear interpolation
    gray_u8 = (norm * 255.0).clip(0, 255).astype(np.uint8)
    pil_gray = Image.fromarray(gray_u8, mode="L").resize((size, size), Image.Resampling.BILINEAR)
    g = np.asarray(pil_gray, dtype=np.float32) / 255.0

    # Viridis/Inferno-inspired perceptual 3-channel colormap for MobileNetV2 RGB filters
    r = np.clip(1.8 * g - 0.3, 0.0, 1.0)
    b = np.clip(1.2 - 1.5 * g, 0.0, 1.0)
    green = np.clip(np.sin(g * np.pi), 0.0, 1.0)
    rgb = np.stack([r, green, b], axis=-1) * 255.0
    return rgb.astype(np.float32)


def waveform_envelope(y: np.ndarray, points: int = 80) -> list[float]:
    """Downsample waveform into normalized [-1, 1] peak envelope points for UI visualization."""
    if len(y) == 0:
        return [0.0] * points
    peak = float(np.max(np.abs(y))) or 1.0
    y_norm = y / peak
    chunks = np.array_split(y_norm, points)
    return [round(float(np.max(np.abs(c))) if len(c) else 0.0, 3) for c in chunks]


def save_audio(pid: int, cid: int, filename: str, data: bytes) -> int:
    """Validate audio, save original file + spectrogram PNG preview, and record in images/samples table."""
    meta = validate_audio(data, filename)
    spec_rgb = compute_spectrogram_rgb(meta["samples"], IMG_SIZE)
    base_id = uuid.uuid4().hex[:8]
    clean = safe_name(filename, "clip.wav")
    stored_audio = f"{base_id}_{clean}"
    stored_spec = f"{base_id}_{Path(clean).stem}_spec.png"

    cdir = class_dir(pid, cid)
    (cdir / stored_audio).write_bytes(data)
    Image.fromarray(spec_rgb.astype(np.uint8)).save(cdir / stored_spec, format="PNG")

    return db.ex(
        """INSERT INTO images(class_id, filename, width, height, size_bytes, media_type, duration_sec, sample_rate, spectrogram_file)
           VALUES(?, ?, ?, ?, ?, 'audio', ?, ?, ?)""",
        (cid, stored_audio, IMG_SIZE, IMG_SIZE, len(data), meta["duration"], meta["sample_rate"], stored_spec),
    )


def load_audio_array(path: Path, size: int = IMG_SIZE) -> np.ndarray:
    """Load an audio file (or its cached spectrogram PNG) into a (size, size, 3) float32 tensor."""
    p = Path(path)
    spec_candidate = p.parent / f"{p.stem}_spec.png"
    if spec_candidate.exists():
        im = Image.open(spec_candidate).convert("RGB").resize((size, size))
        return np.asarray(im, dtype=np.float32)
    meta = validate_audio(p.read_bytes(), p.name)
    return compute_spectrogram_rgb(meta["samples"], size)