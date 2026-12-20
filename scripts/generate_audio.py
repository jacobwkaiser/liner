"""Generate original demo audio for the Liner seed library.

Run with: PYTHONPATH=/tmp/pylibs python3 scripts/generate_audio.py
Requires numpy and ffmpeg (set FFMPEG_BIN to override the default path).
"""
import json
import os
import subprocess
import wave
from pathlib import Path

import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parent.parent
UPLOADS = ROOT / "data" / "uploads"
TMP_WAV = Path("/tmp/liner_demo_wav")
FFMPEG = os.environ.get("FFMPEG_BIN", "/tmp/ffmpeg-tool/node_modules/ffmpeg-static/ffmpeg")
UPLOADS.mkdir(parents=True, exist_ok=True)
TMP_WAV.mkdir(parents=True, exist_ok=True)

rng = np.random.default_rng(20261220)
manifest = {}


def seed(s):
    global rng
    rng = np.random.default_rng(s)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def nsamp(sec):
    return int(round(sec * SR))


def adsr(dur, a=0.01, d=0.1, s=0.75, r=0.15):
    n = nsamp(dur)
    env = np.full(n, s)
    na = min(nsamp(a), n)
    if na:
        env[:na] = np.linspace(0, 1, na) ** 0.7
    nd = min(nsamp(d), max(0, n - na))
    if nd:
        env[na:na + nd] = np.linspace(1, s, nd)
    nr = min(nsamp(r), n)
    if nr:
        env[-nr:] *= np.linspace(1, 0, nr) ** 1.4
    return env


def fft_lowpass(x, cutoff, order=3):
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(X / (1 + (f / cutoff) ** order), n)


def fft_highpass(x, cutoff, order=3):
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(X * ((f / cutoff) ** order) / (1 + (f / cutoff) ** order), n)


def add(buf, start, sig, pan=0.0, gain=1.0):
    if sig is None or len(sig) == 0:
        return
    s = nsamp(start)
    if s >= len(buf):
        return
    off = 0
    if s < 0:
        off = -s
        s = 0
    n = min(len(sig) - off, len(buf) - s)
    if n <= 0:
        return
    l = np.cos((pan + 1) * np.pi / 4) * gain
    r = np.sin((pan + 1) * np.pi / 4) * gain
    buf[s:s + n, 0] += sig[off:off + n] * l
    buf[s:s + n, 1] += sig[off:off + n] * r


def add_st(buf, start, sig, gain=1.0):
    s = nsamp(start)
    if s >= len(buf):
        return
    n = min(len(sig), len(buf) - s)
    if n > 0:
        buf[s:s + n] += sig[:n] * gain


# ---------- instruments ----------

def pad_chord(buf, start, dur, notes, amp=0.1, cutoff=1400, attack=0.8, release=1.0, spread=8):
    n = nsamp(dur)
    t = np.arange(n) / SR
    L = np.zeros(n)
    R = np.zeros(n)
    for m in notes:
        f = hz(m)
        for d in (-spread, 0, spread):
            ph = 2 * np.pi * f * 2 ** (d / 1200) * t + rng.uniform(0, 2 * np.pi)
            s = (np.sin(ph) + 0.38 * np.sin(2 * ph) + 0.18 * np.sin(3 * ph) + 0.08 * np.sin(4 * ph)) / 1.5
            p = rng.uniform(-0.85, 0.85)
            L += s * np.cos((p + 1) * np.pi / 4)
            R += s * np.sin((p + 1) * np.pi / 4)
    env = adsr(dur, attack, 0.5, 0.86, release) * amp / max(1, len(notes))
    L = fft_lowpass(L, cutoff) * env
    R = fft_lowpass(R, cutoff) * env
    add_st(buf, start, np.stack([L, R], axis=1))


def ep_note(m, dur, amp=0.18, decay=1.15, tine=0.16):
    total = dur + 1.4
    n = nsamp(total)
    t = np.arange(n) / SR
    f = hz(m)
    body = np.sin(2 * np.pi * f * t + 1.15 * np.exp(-t * 6) * np.sin(2 * np.pi * 2 * f * t)) * np.exp(-t * decay)
    shimmer = tine * np.sin(2 * np.pi * f * 4 * t + 0.5 * np.sin(2 * np.pi * f * t)) * np.exp(-t * 6.5)
    sig = (body + shimmer) * np.minimum(1, t / 0.006) * amp
    end = nsamp(dur)
    rel = nsamp(0.3)
    sig[end:end + rel] *= np.linspace(1, 0, rel) ** 1.5
    sig[end + rel:] = 0
    return sig


def ep_chord(buf, start, dur, notes, amp=0.14, pan=0.0, strum=0.022, decay=1.15):
    for i, m in enumerate(notes):
        add(buf, start + i * strum, ep_note(m, dur, amp=amp * (0.86 + 0.14 * (i == 0)), decay=decay), pan=pan + (i - 1) * 0.07)


def pad_voice(buf, start, m, dur, amp=0.13, pan=0.0, vib=5.0, attack=0.05, wave_mix=0.2):
    n = nsamp(dur + 0.35)
    t = np.arange(n) / SR
    f = hz(m)
    vibr = 1 + 0.006 * np.sin(2 * np.pi * vib * t + rng.uniform(0, 6)) * np.minimum(1, t * 2.2)
    phase = 2 * np.pi * np.cumsum(f * vibr) / SR
    sig = 0.62 * np.sin(phase) + 0.24 * np.sin(2 * phase + 0.3) * np.exp(-t * 2.2) + wave_mix * np.sin(3 * phase) * np.exp(-t * 4)
    env = adsr(dur + 0.35, attack, 0.22, 0.72, 0.3)
    sig = sig * env * amp
    add(buf, start, sig, pan=pan)
    # soft dotted-eighth echo
    add(buf, start + 0.33, sig, pan=-pan * 0.8, gain=0.24)
    add(buf, start + 0.66, sig, pan=pan * 0.6, gain=0.1)


def pluck_note(m, dur=0.6, amp=0.14, bright=0.65, decay=2.8):
    n = nsamp(dur)
    t = np.arange(n) / SR
    f = hz(m)
    sig = np.zeros(n)
    for k in range(1, 11):
        if k * f > 8500:
            break
        sig += (bright ** (k - 1) / k) * np.sin(2 * np.pi * f * k * (1 + 0.0003 * k * k) * t + rng.uniform(0, 6.28)) * np.exp(-t * (decay + k * 0.85))
    return sig * np.minimum(1, t / 0.003) * amp * 0.95


def bass_note(m, dur, amp=0.34, bright=0.18):
    n = nsamp(dur)
    t = np.arange(n) / SR
    f = hz(m)
    sig = np.sin(2 * np.pi * f * t)
    sig += bright * (np.sin(2 * np.pi * 2 * f * t) + 0.45 * np.sin(2 * np.pi * 3 * f * t) + 0.22 * np.sin(2 * np.pi * 4 * f * t))
    env = adsr(dur, 0.008, 0.16, 0.82, 0.09)
    return sig * env * amp


def kick(amp=0.8, f0=124, f1=45, decay=9.0, length=0.42):
    n = nsamp(length)
    t = np.arange(n) / SR
    freq = f1 + (f0 - f1) * np.exp(-t * 28)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t * decay)
    click = np.exp(-t * 180) * rng.normal(0, 1, n) * 0.22
    return np.tanh((body + click) * 1.45) * amp


def snare(amp=0.3, length=0.22, clap=False):
    n = nsamp(length)
    t = np.arange(n) / SR
    noise = rng.normal(0, 1, n)
    noise = fft_highpass(fft_lowpass(noise, 6500), 1100)
    tone = np.sin(2 * np.pi * 188 * t) * np.exp(-t * 26)
    if clap:
        env = np.zeros(n)
        for d in (0.0, 0.011, 0.024):
            env += np.where(t >= d, np.exp(-(t - d) * 38), 0) * 0.5
        return (noise * env * 0.9 + tone * 0.25) * amp
    env = np.exp(-t * 21)
    return (noise * env * 0.78 + tone * 0.5) * amp


def hat(amp=0.09, open_=False):
    length = 0.32 if open_ else 0.055
    n = nsamp(length)
    t = np.arange(n) / SR
    noise = fft_highpass(rng.normal(0, 1, n), 7200, order=4)
    env = np.exp(-t * (13 if open_ else 80))
    return noise * env * amp


def rim(amp=0.12):
    n = nsamp(0.09)
    t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 820 * t) + 0.5 * np.sin(2 * np.pi * 1420 * t)) * np.exp(-t * 80) * amp


def shaker(amp=0.045):
    n = nsamp(0.09)
    t = np.arange(n) / SR
    env = np.minimum(1, t / 0.012) * np.exp(-t * 42)
    return fft_highpass(rng.normal(0, 1, n), 5200) * env * amp


def step_t(step, beat, swing=0.0):
    return (step * 0.25 + (swing if step % 2 == 1 else 0.0)) * beat


def drums_bar(buf, t0, beat, kicks=(), snares=(), hats=(), opens=(), shakers=(), rims=(), ghost_snares=(),
              swing=0.0, k_amp=0.78, s_amp=0.3, h_amp=0.085, o_amp=0.07, clap=True, electronic=False):
    for s in kicks:
        add(buf, t0 + step_t(s, beat, swing), kick(k_amp, decay=7.0 if electronic else 9.5), pan=0)
    for s in snares:
        sig = snare(s_amp, clap=clap)
        add(buf, t0 + step_t(s, beat, swing), sig, pan=0.02)
        if clap:
            add(buf, t0 + step_t(s, beat, swing), snare(s_amp * 0.55, clap=True), pan=-0.05)
    for s in ghost_snares:
        add(buf, t0 + step_t(s, beat, swing), snare(s_amp * 0.3, clap=False), pan=-0.12)
    for s in hats:
        add(buf, t0 + step_t(s, beat, swing), hat(h_amp), pan=0.22 if s % 4 else -0.1)
    for s in opens:
        add(buf, t0 + step_t(s, beat, swing), hat(o_amp, open_=True), pan=0.18)
    for s in shakers:
        add(buf, t0 + step_t(s, beat, swing), shaker(), pan=-0.28)
    for s in rims:
        add(buf, t0 + step_t(s, beat, swing), rim(), pan=-0.15)


def add_vinyl(buf, level=0.026, seedv=3, pops_per_sec=6.5):
    r = np.random.default_rng(seedv)
    n = len(buf)
    noise = fft_highpass(fft_lowpass(r.normal(0, 1, n), 8500), 400) * 0.14
    imp = np.zeros(n)
    idx = r.choice(n, size=int(n / SR * pops_per_sec), replace=False)
    imp[idx] = r.uniform(-1, 1, len(idx))
    imp = fft_lowpass(imp, 5000)
    crackle = noise + imp * 2.2
    buf[:, 0] += crackle * level
    buf[:, 1] += np.roll(crackle, 37) * level * 0.85


def add_room(buf, level=0.012, seedv=9):
    r = np.random.default_rng(seedv)
    n = len(buf)
    l = fft_highpass(fft_lowpass(r.normal(0, 1, n), 4500), 220) * level
    rr = fft_highpass(fft_lowpass(r.normal(0, 1, n), 4500), 220) * level
    buf[:, 0] += l
    buf[:, 1] += rr


def add_reverb(buf, amount=0.3, decay=1.7, seedv=5, lp=5200):
    r = np.random.default_rng(seedv)
    n = nsamp(decay)
    t = np.arange(n) / SR
    ir = r.normal(0, 1, (n, 2)) * np.exp(-t * (6.9 / decay))[:, None]
    ir[:, 0] = fft_lowpass(ir[:, 0], lp)
    ir[:, 1] = fft_lowpass(ir[:, 1], lp)
    ir[:nsamp(0.012)] = 0
    nfft = 1 << (len(buf) + n - 1).bit_length()
    for c in range(2):
        wet = np.fft.irfft(np.fft.rfft(buf[:, c], nfft) * np.fft.rfft(ir[:, c], nfft), nfft)[:len(buf)]
        buf[:, c] += wet * amount * 0.032


def master(buf, fade_in=0.03, fade_out=0.8, drive=1.15, target=0.9):
    out = buf.copy()
    for c in range(2):
        out[:, c] = fft_highpass(out[:, c], 26, 2)
    peak = np.max(np.abs(out)) + 1e-9
    out = out / peak
    out = np.tanh(out * drive) / np.tanh(drive)
    n = len(out)
    ni = min(nsamp(fade_in), n)
    no = min(nsamp(fade_out), n)
    if ni:
        out[:ni] *= np.linspace(0, 1, ni)[:, None] ** 0.8
    if no:
        out[-no:] *= np.linspace(1, 0, no)[:, None] ** 1.3
    out = out / (np.max(np.abs(out)) + 1e-9) * target
    return out


def peaks_of(buf, bars=96):
    mono = np.abs(buf).mean(axis=1)
    n = len(mono)
    vals = []
    for i in range(bars):
        seg = mono[int(i * n / bars):max(int(i * n / bars) + 1, int((i + 1) * n / bars))]
        vals.append(np.sqrt(np.mean(seg ** 2)))
    arr = np.array(vals)
    arr = arr / (arr.max() + 1e-9)
    arr = np.clip(np.sqrt(arr) * 0.93 + 0.05, 0.08, 1.0)
    return [round(float(x), 3) for x in arr]


def save(song, key, filename, title):
    buf = master(song)
    wav_path = TMP_WAV / f"{key}.wav"
    pcm = np.int16(np.clip(buf, -1, 1) * 32767)
    with wave.open(str(wav_path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    out_mp3 = UPLOADS / filename
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(wav_path), "-codec:a", "libmp3lame", "-b:a", "160k", "-ar", "44100", str(out_mp3)], check=True)
    manifest[key] = {
        "title": title,
        "file": filename,
        "duration": round(len(buf) / SR, 2),
        "size": out_mp3.stat().st_size,
        "peaks": peaks_of(buf),
    }
    print(f"rendered {filename}  {manifest[key]['duration']}s  {manifest[key]['size']//1024}KB")


def song_buffer(dur):
    return np.zeros((nsamp(dur), 2))


# ---------- 1. Velvet Static ----------

def render_velvet(final=True, version=3):
    seed(101 + version)
    bpm = 94
    beat = 60 / bpm
    bars = 28 if final else 16
    buf = song_buffer(bars * 4 * beat + 1.4)
    prog = [
        (42, [54, 57, 61, 64, 68]),   # F#m9
        (38, [50, 57, 61, 64, 66]),   # Dmaj9
        (45, [52, 57, 59, 61, 64]),   # Aadd9
        (40, [52, 56, 59, 61, 66]),   # E6/9
    ]
    if final:
        for b in range(bars):
            t0 = b * 4 * beat
            root, notes = prog[b % 4]
            # airy pad
            pad_chord(buf, t0, 4 * beat - 0.2, notes[1:], amp=0.075, cutoff=1150, attack=0.7, release=0.9)
            # electric piano comp
            if b < 4:
                ep_chord(buf, t0, 2.4, notes, amp=0.14, strum=0.05, decay=1.0)
                ep_chord(buf, t0 + 2.5 * beat, 1.2, notes[1:], amp=0.08, strum=0.04, decay=1.4)
            else:
                ep_chord(buf, t0, 1.7, notes, amp=0.13, strum=0.02, decay=1.15)
                if b % 4 != 3:
                    ep_chord(buf, t0 + 2.5 * beat, 1.0, notes[2:], amp=0.075, strum=0.018, decay=1.5)
        # drums
        for b in range(4, bars - 3):
            t0 = b * 4 * beat
            if b < 8:
                drums_bar(buf, t0, beat, kicks=(0, 6, 10), snares=(4, 12), hats=(0, 2, 4, 6, 8, 10, 12, 14), shakers=(2, 6, 10, 14),
                          ghost_snares=(15,), swing=0.07, k_amp=0.72, s_amp=0.24, h_amp=0.06, clap=False)
            else:
                drums_bar(buf, t0, beat, kicks=(0, 6, 10, 11), snares=(4, 12), hats=(0, 2, 4, 6, 8, 10, 12, 14, 15),
                          opens=(6, 14), shakers=(1, 3, 5, 7, 9, 11, 13, 15) if b >= 12 else (),
                          rims=(7, 13), ghost_snares=(9, 15), swing=0.075, k_amp=0.8, s_amp=0.27, h_amp=0.065, o_amp=0.055, clap=True)
        # bass
        for b in range(4, bars - 2):
            t0 = b * 4 * beat
            root, _ = prog[b % 4]
            add(buf, t0, bass_note(root, 1.15 * beat, amp=0.33, bright=0.12), pan=0)
            add(buf, t0 + 1.5 * beat, bass_note(root, 0.42 * beat, amp=0.23, bright=0.12), pan=0)
            add(buf, t0 + 2.5 * beat, bass_note(root, 0.95 * beat, amp=0.3, bright=0.16), pan=0)
            if b % 4 == 3:
                add(buf, t0 + 3.5 * beat, bass_note(root + 7, 0.42 * beat, amp=0.22, bright=0.14), pan=0)
        # lead motif from bar 12
        motif = [
            (0.0, 66, 0.9), (1.0, 69, 0.45), (1.5, 68, 0.45), (2.0, 66, 0.9), (3.0, 64, 0.45), (3.5, 61, 0.45),
            (4.0, 64, 1.3), (5.5, 66, 0.45), (6.0, 68, 0.9), (7.0, 66, 0.9),
            (8.0, 69, 0.9), (9.0, 73, 0.45), (9.5, 71, 0.45), (10.0, 69, 0.9), (11.0, 66, 0.45), (11.5, 68, 0.45),
            (12.0, 64, 0.9), (13.0, 61, 0.9), (14.0, 64, 1.7),
        ]
        for start_bar in range(12, 24, 4):
            for (bt, m, d) in motif:
                if start_bar == 12 and bt < 4:
                    continue
                if start_bar == 20 and bt >= 8:
                    continue
                pad_voice(buf, start_bar * 4 * beat + bt * beat, m, d * beat, amp=0.115, pan=0.12 if int(bt * 2) % 2 else -0.18, attack=0.04, vib=5.0)
        add_vinyl(buf, 0.03 if final else 0.04, 11)
        add_reverb(buf, 0.32, 2.0, 12, 5000)
    else:
        # v1: rough first take, EP + room noise only
        for b in range(bars):
            t0 = b * 4 * beat + 0.02 * np.sin(b)
            root, notes = prog[b % 4]
            ep_chord(buf, t0, 2.8, notes, amp=0.19, strum=0.06, decay=0.88)
            if b % 2 == 1:
                ep_chord(buf, t0 + 2.5 * beat, 1.0, notes[:3], amp=0.1, strum=0.05, decay=1.3)
        add_vinyl(buf, 0.045, 13, 8)
        add_reverb(buf, 0.24, 1.5, 14, 4300)
    return buf


# ---------- 2. Neon Hours ----------

def render_neon(final=True):
    seed(211)
    bpm = 104
    beat = 60 / bpm
    bars = 32 if final else 20
    buf = song_buffer(bars * 4 * beat + 1.6)
    prog = [
        (35, [47, 50, 54, 57, 61]),   # Bm9
        (43, [50, 55, 59, 62, 66]),   # Gmaj7
        (38, [50, 54, 57, 61, 64]),   # Dmaj9
        (45, [49, 52, 56, 59, 61]),   # A6/9
    ]
    arp_steps = [0, 2, 4, 6, 8, 10, 12, 14]
    for b in range(bars):
        t0 = b * 4 * beat
        root, notes = prog[b % 4]
        pad_chord(buf, t0, 4 * beat - 0.15, notes, amp=0.1, cutoff=1800, attack=0.35, release=0.6)
        ep_chord(buf, t0, 1.4, notes[:4], amp=0.075, strum=0.018, decay=1.5)
        # delayed pluck arpeggio
        seq = [notes[1] + 12, notes[2] + 12, notes[3] + 12, notes[4] + 12, notes[2] + 12, notes[3] + 12, notes[1] + 24, notes[3] + 12]
        for k, s in enumerate(arp_steps):
            if b < 2 and k % 2 == 1:
                continue
            m = seq[k % 8]
            pan = 0.5 * np.sin((k + b) * 1.3)
            sig = pluck_note(m, 0.5, amp=0.062, bright=0.58, decay=3.8)
            add(buf, t0 + step_t(s, beat, 0.04), sig, pan=pan)
            add(buf, t0 + step_t(s + 3, beat, 0.04), sig, pan=-pan, gain=0.28)
    # drums
    if final:
        for b in range(2, bars - 3):
            t0 = b * 4 * beat
            if b < 4:
                drums_bar(buf, t0, beat, kicks=(0, 8), hats=(2, 6, 10, 14), shakers=(4, 12), k_amp=0.68, h_amp=0.055, clap=False)
            elif b < 8:
                drums_bar(buf, t0, beat, kicks=(0, 6, 8), snares=(4, 12), hats=(0, 2, 4, 6, 8, 10, 12, 14), opens=(2, 10), shakers=(1, 5, 9, 13),
                          k_amp=0.76, s_amp=0.24, h_amp=0.065, o_amp=0.055, clap=True)
            else:
                drums_bar(buf, t0, beat, kicks=(0, 6, 8, 14), snares=(4, 12), hats=(0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15), opens=(2, 10),
                          shakers=(1, 3, 5, 7, 9, 11, 13, 15), rims=(11,), swing=0.035, k_amp=0.82, s_amp=0.28, h_amp=0.058, o_amp=0.062, clap=True, electronic=True)
        # bass line
        for b in range(4, bars - 2):
            t0 = b * 4 * beat
            root, _ = prog[b % 4]
            low = root + 12 if root < 36 else root
            pattern = [(0.0, 0.42, 0), (0.5, 0.36, 0), (1.0, 0.36, 0), (1.5, 0.36, 12), (2.0, 0.42, 0), (2.5, 0.36, 0), (3.0, 0.36, 7), (3.5, 0.36, 12)]
            if b % 4 == 3:
                pattern = [(0.0, 0.42, 0), (0.5, 0.36, 0), (1.0, 0.36, 12), (1.5, 0.36, 0), (2.0, 0.36, 7), (2.5, 0.36, 10), (3.0, 0.36, 12), (3.5, 0.36, 7)]
            for (bt, d, off) in pattern:
                add(buf, t0 + bt * beat, bass_note(low + off, d * beat, amp=0.27, bright=0.32), pan=0)
        # lead hook
        hook = [
            (0.0, 78, 0.9), (1.0, 81, 0.45), (1.5, 83, 0.45), (2.0, 81, 0.9), (3.0, 78, 0.9),
            (4.0, 76, 0.45), (4.5, 78, 0.45), (5.0, 74, 0.9), (6.0, 78, 1.6),
            (8.0, 78, 0.9), (9.0, 81, 0.45), (9.5, 83, 0.45), (10.0, 86, 0.9), (11.0, 83, 0.45), (11.5, 81, 0.45),
            (12.0, 78, 0.9), (13.0, 76, 0.9), (14.0, 73, 0.9), (15.0, 76, 0.9),
        ]
        for start_bar in range(16, 29, 4):
            for (bt, m, d) in hook:
                if start_bar == 28 and bt >= 8:
                    continue
                pad_voice(buf, start_bar * 4 * beat + bt * beat, m, d * beat, amp=0.15, pan=0.15 if int(bt * 2) % 2 else -0.2, attack=0.025, vib=5.6, wave_mix=0.3)
        add_vinyl(buf, 0.014, 21, 2.0)
        add_reverb(buf, 0.27, 1.6, 22, 6000)
    else:
        # v1 rough instrumental bounce
        for b in range(bars):
            t0 = b * 4 * beat
            root, notes = prog[b % 4]
            pad_chord(buf, t0, 4 * beat - 0.2, notes, amp=0.13, cutoff=1050, attack=0.5, release=0.5)
            if b >= 4:
                for bt in (0, 1.5, 2.5):
                    add(buf, t0 + bt * beat, bass_note(root + 12, 0.3 * beat, amp=0.24, bright=0.1), pan=0)
                add(buf, t0, kick(0.6, decay=11))
                add(buf, t0 + 2 * beat, kick(0.52, decay=11))
                add(buf, t0 + beat, hat(0.05), pan=0.2)
                add(buf, t0 + 3 * beat, hat(0.05), pan=-0.1)
        add_room(buf, 0.016, 23)
        add_reverb(buf, 0.3, 1.5, 24, 4000)
    return buf


# ---------- 3. Slow Motion Sunrise ----------

def render_slow():
    seed(307)
    bpm = 83
    beat = 60 / bpm
    bars = 22
    buf = song_buffer(bars * 4 * beat + 2.4)
    prog = [
        (38, [50, 57, 61, 64, 66]),   # Dmaj9
        (47, [50, 54, 57, 61, 62]),   # Bm9
        (43, [50, 54, 57, 59, 62]),   # Gmaj9
        (45, [49, 52, 56, 59, 61]),   # A6/9
    ]
    for b in range(bars):
        t0 = b * 4 * beat
        root, notes = prog[b % 4]
        pad_chord(buf, t0, 4 * beat + 0.2, notes, amp=0.115, cutoff=1250, attack=1.0, release=1.2, spread=11)
        pad_chord(buf, t0 + 0.2, 4 * beat, [notes[2] + 12, notes[3] + 12], amp=0.026, cutoff=2600, attack=1.4, release=1.3, spread=6)
        ep_chord(buf, t0 + 0.03, 2.6, notes, amp=0.092, strum=0.075, decay=0.95)
        if b % 2 == 1:
            ep_chord(buf, t0 + 2.5 * beat, 1.2, notes[1:4], amp=0.06, strum=0.05, decay=1.45)
        # soft bass
        add(buf, t0, bass_note(root, 2.2 * beat, amp=0.24, bright=0.08))
        add(buf, t0 + 2.5 * beat, bass_note(root, 1.15 * beat, amp=0.2, bright=0.08))
        # eighth-note guitar sparkle
        pattern = [notes[1] + 12, notes[3] + 12, notes[2] + 12, notes[4] + 12, notes[1] + 24, notes[3] + 12, notes[2] + 12, notes[4] + 12]
        for k, m in enumerate(pattern):
            if b < 2 and k % 2 == 1:
                continue
            if b >= bars - 3 and k > 4:
                continue
            add(buf, t0 + k * 0.5 * beat, pluck_note(m, 0.9, amp=0.047, bright=0.46, decay=2.6), pan=0.45 * np.sin(k * 0.9 + b))
    for b in range(4, bars - 3):
        t0 = b * 4 * beat
        add(buf, t0, kick(0.62, f0=105, decay=10, length=0.5))
        add(buf, t0 + 2.5 * beat, kick(0.42, f0=100, decay=12, length=0.4))
        if b >= 8:
            add(buf, t0 + 2 * beat, snare(0.15, clap=True), pan=0.05)
            add(buf, t0 + 2 * beat, rim(0.08), pan=-0.1)
        for k in range(8):
            add(buf, t0 + k * 0.5 * beat, shaker(0.028), pan=0.3 if k % 2 else -0.25)
        if b >= 12:
            add(buf, t0 + 3.5 * beat, hat(0.05), pan=0.25)
    melody = [
        (0, 76, 2.2), (2.5, 78, 0.8), (3.5, 76, 0.45),
        (4, 73, 1.8), (6, 74, 1.0), (7, 73, 0.8),
        (8, 69, 2.0), (10.5, 71, 0.7), (11.5, 73, 0.45),
        (12, 74, 1.5), (13.5, 76, 0.45), (14, 78, 1.7),
    ]
    for start_bar in (8, 16):
        for (bt, m, d) in melody:
            bar_abs = start_bar + int(bt // 4)
            if bar_abs >= bars - 3:
                continue
            t = start_bar * 4 * beat + bt * beat
            pad_voice(buf, t, m, d * beat, amp=0.13, pan=0.1 if int(bt * 2) % 2 else -0.15, attack=0.08, vib=4.4, wave_mix=0.12)
            pad_voice(buf, t, m - 12, d * beat, amp=0.045, pan=0, attack=0.1, vib=4.4, wave_mix=0.0)
    add_room(buf, 0.015, 31)
    add_reverb(buf, 0.4, 2.3, 32, 4600)
    return buf


# ---------- 4. Paper Rooms ----------

def render_paper(final=True):
    seed(401)
    bpm = 86
    beat = 60 / bpm
    bars = 28 if final else 16
    buf = song_buffer(bars * 4 * beat + 1.4)
    prog = [
        (36, [48, 51, 55, 58, 62]),   # Cm9
        (44, [48, 51, 55, 58, 60]),   # Abmaj9
        (39, [51, 55, 58, 62, 65]),   # Ebmaj9
        (43, [50, 53, 57, 58, 62]),   # Gm9
    ]
    for b in range(bars):
        t0 = b * 4 * beat
        root, notes = prog[b % 4]
        if final:
            ep_chord(buf, t0 + 0.012, 2.0, notes, amp=0.17, strum=0.028, decay=1.0)
            ep_chord(buf, t0 + 2.5 * beat, 1.05, notes[1:], amp=0.09, strum=0.022, decay=1.5)
            if b >= 2:
                pad_chord(buf, t0, 4 * beat, notes[1:4], amp=0.042, cutoff=900, attack=0.6, release=0.7)
        else:
            ep_chord(buf, t0 + 0.02, 2.8, notes, amp=0.2, strum=0.04, decay=0.9)
    if final:
        for b in range(4, bars - 2):
            t0 = b * 4 * beat
            if b < 8:
                drums_bar(buf, t0, beat, kicks=(0, 6, 10), snares=(4, 12), hats=(0, 2, 4, 6, 8, 10, 12, 14), swing=0.1,
                          k_amp=0.68, s_amp=0.2, h_amp=0.052, clap=False)
            else:
                drums_bar(buf, t0, beat, kicks=(0, 6, 10, 11), snares=(4, 12), hats=(0, 2, 4, 6, 8, 10, 12, 14, 15),
                          shakers=(1, 3, 5, 7, 9, 11, 13, 15), ghost_snares=(7, 14), rims=(13,), swing=0.1,
                          k_amp=0.76, s_amp=0.23, h_amp=0.055, clap=False)
        for b in range(4, bars - 2):
            t0 = b * 4 * beat
            root, _ = prog[b % 4]
            add(buf, t0, bass_note(root, 0.8 * beat, amp=0.33, bright=0.11))
            add(buf, t0 + 1.5 * beat, bass_note(root, 0.4 * beat, amp=0.24, bright=0.1))
            add(buf, t0 + 2.5 * beat, bass_note(root, 0.7 * beat, amp=0.3, bright=0.12))
            if b % 4 == 3:
                add(buf, t0 + 3.5 * beat, bass_note(root + 5, 0.42 * beat, amp=0.22, bright=0.1))
        # lazy electric piano / pluck melody
        melody = [(0.0, 74, 1.4), (1.5, 72, 0.6), (2.0, 70, 0.9), (3.0, 67, 0.85),
                  (4.0, 70, 1.5), (5.5, 72, 0.5), (6.0, 74, 0.85), (7.0, 75, 0.85),
                  (8.0, 74, 1.4), (9.5, 70, 0.6), (10.0, 67, 0.9), (11.0, 65, 0.45), (11.5, 67, 0.45),
                  (12.0, 70, 2.1)]
        for start_bar in (12, 20):
            for (bt, m, d) in melody:
                if start_bar == 20 and bt >= 8:
                    continue
                add(buf, start_bar * 4 * beat + bt * beat, ep_note(m, d * beat, amp=0.11, decay=1.5, tine=0.3), pan=0.16)
                add(buf, start_bar * 4 * beat + bt * beat + 0.08, ep_note(m - 12, d * beat, amp=0.055, decay=1.8, tine=0.1), pan=-0.12)
        add_vinyl(buf, 0.062, 41, 10)
        add_room(buf, 0.012, 42)
        add_reverb(buf, 0.24, 1.6, 43, 3600)
    else:
        for b in range(4, bars - 1):
            t0 = b * 4 * beat
            add(buf, t0, kick(0.55, f0=105, decay=11, length=0.45))
            add(buf, t0 + 2.5 * beat, kick(0.38, f0=100, decay=12, length=0.4))
            add(buf, t0 + 1.5 * beat, rim(0.055), pan=0.15)
            add(buf, t0 + 3.5 * beat, shaker(0.035), pan=-0.2)
        add_vinyl(buf, 0.075, 44, 12)
        add_room(buf, 0.018, 45)
        add_reverb(buf, 0.2, 1.4, 46, 3300)
    return buf


# ---------- 5. Afterglow Loop ----------

def render_afterglow():
    seed(503)
    bpm = 86
    beat = 60 / bpm
    bars = 18
    buf = song_buffer(bars * 4 * beat + 1.8)
    prog = [
        (39, [51, 55, 58, 62, 65]),   # Ebmaj9
        (36, [48, 51, 55, 58, 62]),   # Cm9
        (44, [48, 51, 55, 58, 60]),   # Abmaj9
        (46, [50, 53, 57, 60, 62]),   # Bbmaj9
    ]
    for b in range(bars):
        t0 = b * 4 * beat
        root, notes = prog[b % 4]
        pad_chord(buf, t0, 4 * beat, notes, amp=0.075, cutoff=1050, attack=0.8, release=0.8)
        ep_chord(buf, t0 + 0.02, 2.2, notes, amp=0.16, strum=0.035, decay=1.0)
        add(buf, t0 + 2.5 * beat, ep_note(notes[2] + 12, 0.9 * beat, amp=0.075, decay=1.9, tine=0.3), pan=0.25)
        add(buf, t0 + 3.0 * beat, ep_note(notes[3] + 12, 0.7 * beat, amp=0.06, decay=2.1, tine=0.3), pan=-0.2)
        add(buf, t0, bass_note(root, 2.0 * beat, amp=0.29, bright=0.09))
        add(buf, t0 + 2.5 * beat, bass_note(root, 0.9 * beat, amp=0.23, bright=0.09))
        if b >= 3:
            add(buf, t0, kick(0.5, f0=100, decay=11, length=0.45))
            add(buf, t0 + 2.5 * beat, kick(0.33, f0=96, decay=12, length=0.38))
            for k, s in enumerate((2, 6, 10, 14)):
                add(buf, t0 + step_t(s, beat, 0.1), shaker(0.035), pan=0.25 if k % 2 else -0.25)
            add(buf, t0 + 2 * beat + 0.05, rim(0.075), pan=0.1)
        if b >= 8 and b < bars - 2:
            for (bt, m) in ((1.5, 77), (3.0, 79), (3.5, 77), (0.5, 74)):
                add(buf, t0 + bt * beat, pluck_note(m, 0.6, amp=0.042, bright=0.45, decay=3.0), pan=0.35 * np.sin(bt + b))
    add_vinyl(buf, 0.06, 51, 9)
    add_room(buf, 0.012, 52)
    add_reverb(buf, 0.3, 1.8, 53, 3800)
    return buf


# ---------- 6. Morning, Somehow (demo) ----------

def render_morning():
    seed(601)
    bpm = 76
    beat = 60 / bpm
    bars = 20
    buf = song_buffer(bars * 4 * beat + 1.5)
    chords = [
        (43, [55, 59, 62, 66, 71]),   # Gadd9-ish (root 43 is G2)
        (42, [57, 62, 64, 66, 69]),   # D/F#
        (40, [55, 59, 62, 64, 67]),   # Em7
        (36, [55, 60, 62, 64, 67]),   # Cadd9 (voiced open)
    ]
    for b in range(bars):
        t0 = b * 4 * beat
        root, notes = chords[b % 4]
        # fingerpicked pattern: 8 eighth notes
        pat = [root + 12, notes[1], notes[3] - 12 if notes[3] - 12 > 45 else notes[3], notes[2], notes[4] - 12 if notes[4] - 12 > 45 else notes[4], notes[2], notes[3] - 12 if notes[3] - 12 > 45 else notes[3], notes[1]]
        for k, m in enumerate(pat):
            jitter = rng.uniform(-0.012, 0.012)
            accent = 1.0 if k in (0, 4) else 0.7
            add(buf, t0 + k * 0.5 * beat + jitter, pluck_note(m, 1.7, amp=0.105 * accent, bright=0.5, decay=2.0), pan=-0.12 + 0.25 * (k % 2))
        # soft pad under second half
        if b >= 4:
            pad_chord(buf, t0, 4 * beat, notes[:4], amp=0.038, cutoff=1050, attack=0.9, release=0.8)
            add(buf, t0, bass_note(root, 1.8 * beat, amp=0.17, bright=0.06))
    melody = [
        (0, 67, 1.7), (2, 69, 0.9), (3, 71, 0.9),
        (4, 74, 2.0), (6.5, 71, 0.8), (7.5, 69, 0.45),
        (8, 67, 1.4), (9.5, 64, 0.8), (10.5, 66, 1.3),
        (12, 67, 1.7), (14, 66, 0.8), (15, 64, 0.85),
    ]
    t_mel = 4 * 4 * beat
    for (bt, m, d) in melody:
        tt = t_mel + bt * beat
        if tt < (bars - 4) * 4 * beat:
            pad_voice(buf, tt, m, d * beat, amp=0.1, pan=-0.05, attack=0.09, vib=4.6, wave_mix=0.15)
            pad_voice(buf, tt + 0.02, m - 12, d * beat, amp=0.04, pan=0.1, attack=0.12, vib=4.6, wave_mix=0.05)
    # birds
    for tb in (2.0, 9.4, 17.8, 25.1, 36.4, 44.2, 52.7, 61.0, 68.5, 76.0):
        for rep in range(rng.integers(2, 5)):
            t = tb + rep * rng.uniform(0.09, 0.15)
            n = nsamp(0.09)
            tarr = np.arange(n) / SR
            f0 = rng.uniform(2600, 3900)
            sweep = f0 + rng.uniform(300, 900) * np.sin(np.pi * tarr / 0.09)
            phase = 2 * np.pi * np.cumsum(sweep) / SR
            chirp = np.sin(phase) * np.sin(np.pi * tarr / 0.09) ** 1.5 * 0.05
            add(buf, t, chirp, pan=rng.uniform(-0.8, 0.8))
    add_room(buf, 0.022, 61)
    add_reverb(buf, 0.22, 1.3, 62, 4200)
    return buf


# ---------- 7. Salt Air ----------

def render_salt():
    seed(701)
    dur = 84
    n = nsamp(dur)
    buf = np.zeros((n, 2))
    t = np.arange(n) / SR
    # ocean wash
    for c in range(2):
        r = np.random.default_rng(700 + c)
        noise = fft_highpass(fft_lowpass(r.normal(0, 1, n), 1500), 90)
        swell = 0.55 + 0.45 * np.sin(2 * np.pi * 0.085 * t + c * 0.6) * np.sin(2 * np.pi * 0.027 * t + 1.1) ** 2
        buf[:, c] += noise * swell * 0.075
    sections = [
        (0.0, 16.0, [50, 57, 61, 64, 66], 38),    # Dmaj9
        (15.0, 16.5, [50, 54, 57, 61, 64], 40),   # Bm11-ish
        (30.0, 16.5, [50, 54, 57, 59, 62], 43),   # Gmaj9
        (45.0, 16.0, [49, 52, 57, 59, 64], 45),   # Aadd9
        (59.5, 18.0, [50, 57, 61, 64, 66], 38),   # Dmaj9
    ]
    for (st, du, notes, root) in sections:
        pad_chord(buf, st, du, notes, amp=0.16, cutoff=980, attack=3.2, release=3.8, spread=12)
        pad_chord(buf, st + 1.5, du - 2.0, [notes[2] + 12, notes[4] + 12], amp=0.034, cutoff=2300, attack=3.0, release=3.5, spread=8)
        add(buf, st, bass_note(root, du - 1.5, amp=0.16, bright=0.06))
    # slow guitar-pluck phrases
    phrases = [
        (3.5, [62, 69, 66, 74]), (9.0, [66, 69, 71, 66]),
        (17.5, [62, 66, 69, 74]), (24.0, [71, 69, 66, 64]),
        (32.0, [62, 67, 69, 71]), (38.5, [74, 71, 69, 67]),
        (47.0, [64, 69, 71, 73]), (53.5, [71, 69, 64, 62]),
        (61.5, [62, 69, 74, 78]), (68.0, [74, 69, 66, 62]), (74.0, [69, 66, 62, 62]),
    ]
    for (st, notes) in phrases:
        for k, m in enumerate(notes):
            add(buf, st + k * 0.42, pluck_note(m + 12, 3.2, amp=0.085, bright=0.42, decay=0.9), pan=-0.3 + 0.2 * k)
            add(buf, st + k * 0.42 + 1.15, pluck_note(m + 12, 2.6, amp=0.028, bright=0.35, decay=1.1), pan=0.4 - 0.2 * k)
    # distant bell tones
    for (st, m) in ((6.0, 86), (21.0, 88), (35.0, 83), (50.0, 88), (65.0, 86)):
        nn = nsamp(4.0)
        tt = np.arange(nn) / SR
        bell = (np.sin(2 * np.pi * hz(m) * tt) + 0.3 * np.sin(2 * np.pi * hz(m) * 2.01 * tt)) * np.exp(-tt * 1.1) * np.minimum(1, tt / 0.05) * 0.035
        add(buf, st, bell, pan=0.3)
    add_reverb(buf, 0.55, 3.0, 71, 5000)
    return buf


# ---------- 8. After Party ----------

def render_party():
    seed(811)
    bpm = 118
    beat = 60 / bpm
    bars = 36
    buf = song_buffer(bars * 4 * beat + 1.8)
    prog = [
        (42, [54, 57, 61, 64]),   # F#m7
        (38, [50, 54, 57, 62]),   # Dadd9
        (45, [52, 57, 61, 64]),   # Aadd9
        (40, [52, 56, 59, 64]),   # E
    ]
    arp_shape = [0, 2, 1, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2]
    for b in range(bars):
        t0 = b * 4 * beat
        root, notes = prog[b % 4]
        pad_chord(buf, t0, 4 * beat - 0.05, notes + [notes[1] + 12], amp=0.105, cutoff=2100, attack=0.18, release=0.4)
        bright = 0.5 if 24 <= b < 28 else 0.72
        # 16th arp
        for s in range(16):
            if b < 2 and s % 2 == 1:
                continue
            m = notes[arp_shape[s] % 4] + 24
            if s in (3, 7, 11, 15):
                m += 12
            add(buf, t0 + s * 0.25 * beat, pluck_note(m, 0.28, amp=0.058 * (1 if b >= 2 else 0.8), bright=bright, decay=5.2), pan=0.45 * np.sin(s * 0.8 + b * 0.5))
        if b < 4:
            continue
        # drums
        if b < 8:
            drums_bar(buf, t0, beat, kicks=(0, 4, 8, 12), hats=(2, 6, 10, 14), shakers=(1, 3, 5, 7, 9, 11, 13, 15), k_amp=0.7, h_amp=0.045, clap=False, electronic=True)
        elif 24 <= b < 28:
            drums_bar(buf, t0, beat, kicks=(0, 10), snares=(8,), hats=(0, 2, 4, 6, 8, 10, 12, 14), shakers=(1, 5, 9, 13), k_amp=0.6, s_amp=0.15, h_amp=0.045, clap=True, electronic=True)
        else:
            drums_bar(buf, t0, beat, kicks=(0, 4, 8, 12), snares=(4, 12), hats=(1, 3, 5, 7, 9, 11, 13, 15), opens=(2, 6, 10, 14),
                      shakers=(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15), k_amp=0.86, s_amp=0.3, h_amp=0.05, o_amp=0.072, clap=True, electronic=True)
        # synth bass
        low = root if root >= 38 else root + 12
        pattern = [(0, 0.42, 0), (0.5, 0.35, 0), (1, 0.35, 12), (1.5, 0.35, 0), (2, 0.42, 0), (2.5, 0.35, 0), (3, 0.35, 12), (3.5, 0.35, 7)]
        for (bt, d, off) in pattern:
            add(buf, t0 + bt * beat, bass_note(low + off, d * beat, amp=0.28, bright=0.4), pan=0)
    # lead hook
    hook = [
        (0, 81, 1.0), (1, 85, 0.45), (1.5, 83, 0.45), (2, 81, 0.9), (3, 78, 0.45), (3.5, 76, 0.45),
        (4, 78, 0.9), (5, 81, 0.45), (5.5, 83, 0.45), (6, 85, 1.7), (8, 83, 0.9), (9, 81, 0.45), (9.5, 78, 0.45), (10, 76, 0.9), (11, 73, 0.9),
        (12, 76, 0.9), (13, 78, 0.9), (14, 81, 1.8), (16, 81, 0.9), (17, 85, 0.45), (17.5, 86, 0.45), (18, 85, 0.9), (19, 81, 0.9),
        (20, 83, 0.9), (21, 81, 0.45), (21.5, 78, 0.45), (22, 76, 0.9), (23, 78, 0.9),
        (24, 73, 0.9), (25, 76, 0.45), (25.5, 78, 0.45), (26, 81, 1.8), (28, 81, 1.0), (29, 78, 0.9), (30, 76, 0.9), (31, 73, 1.8),
    ]
    for start_bar in (8, 20):
        for (bt, m, d) in hook:
            t = start_bar * 4 * beat + bt * beat
            if t > (bars - 3) * 4 * beat:
                continue
            pad_voice(buf, t, m, d * beat, amp=0.15, pan=0.18 if int(bt * 2) % 2 else -0.18, attack=0.018, vib=5.8, wave_mix=0.34)
            add(buf, t, pluck_note(m, d * beat + 0.2, amp=0.05, bright=0.66, decay=2.2), pan=-0.1)
    add_vinyl(buf, 0.012, 81, 2.0)
    add_reverb(buf, 0.24, 1.5, 82, 6500)
    return buf


# ---------- 9. basement tape (voice memo) ----------

def render_basement():
    seed(901)
    bpm = 70
    beat = 60 / bpm
    bars = 14
    buf = song_buffer(bars * 4 * beat + 1.0)
    prog = [
        (38, [50, 57, 62, 66]),   # D
        (45, [52, 57, 61, 64]),   # A
        (47, [54, 59, 62, 66]),   # Bm
        (43, [55, 59, 62, 67]),   # G
    ]
    for b in range(bars):
        t0 = b * 4 * beat
        root, notes = prog[b % 4]
        pat = [root + 12, notes[1], notes[3] - 12 if notes[3] - 12 > 45 else notes[3], notes[2], notes[3], notes[2], notes[1], root + 12]
        for k, m in enumerate(pat):
            jitter = rng.uniform(-0.02, 0.02)
            add(buf, t0 + k * 0.5 * beat + jitter, pluck_note(m, 1.5, amp=0.125 * (1.0 if k in (0, 4) else 0.72), bright=0.48, decay=2.2), pan=-0.15 + 0.25 * (k % 2))
    melody = [(0, 66, 1.2), (1.5, 69, 0.8), (2.5, 71, 0.8), (3.5, 69, 0.5),
              (4, 66, 1.4), (5.5, 64, 0.8), (6.5, 62, 0.8), (7.5, 64, 0.5),
              (8, 62, 1.2), (9.5, 64, 0.8), (10.5, 66, 1.1),
              (12, 69, 1.2), (13.5, 66, 0.8), (14.5, 64, 0.9), (15.5, 62, 0.45)]
    for start_bar in (2, 8):
        for (bt, m, d) in melody:
            t = start_bar * 4 * beat + bt * beat
            if t > (bars - 1.2) * 4 * beat:
                continue
            pad_voice(buf, t, m, d * beat, amp=0.085, pan=0.08, attack=0.07, vib=4.8, wave_mix=0.1)
    add_room(buf, 0.035, 91)
    add_vinyl(buf, 0.028, 92, 4)
    add_reverb(buf, 0.18, 1.1, 93, 3500)
    # slight tape wobble by mixing a delayed copy
    out = buf.copy()
    out[1000:] += buf[:-1000, ::-1] * 0.04
    return out


if __name__ == "__main__":
    save(render_velvet(False, 1), "velvet_v1", "velvet-static-v1.mp3", "Velvet Static (first take)")
    save(render_velvet(True, 3), "velvet_v3", "velvet-static-v3.mp3", "Velvet Static")
    save(render_neon(False), "neon_v1", "neon-hours-v1.mp3", "Neon Hours (rough bounce)")
    save(render_neon(True), "neon_v2", "neon-hours-v2.mp3", "Neon Hours")
    save(render_slow(), "slow_v1", "slow-motion-sunrise-v1.mp3", "Slow Motion Sunrise")
    save(render_paper(False), "paper_v1", "paper-rooms-v1.mp3", "Paper Rooms (early loop)")
    save(render_paper(True), "paper_v2", "paper-rooms-v2.mp3", "Paper Rooms")
    save(render_afterglow(), "afterglow_v1", "afterglow-loop-v1.mp3", "Afterglow Loop")
    save(render_morning(), "morning_v1", "morning-somehow-v1.mp3", "Morning, Somehow (demo)")
    save(render_salt(), "salt_v1", "salt-air-v1.mp3", "Salt Air")
    save(render_party(), "party_v1", "after-party-v1.mp3", "After Party")
    save(render_basement(), "basement_v1", "basement-tape-v1.mp3", "basement tape (voice memo)")
    (ROOT / "data" / "audio_manifest.json").write_text(json.dumps(manifest, indent=2))
    print("DONE", len(manifest), "files")
