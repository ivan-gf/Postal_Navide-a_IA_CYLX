"""Genera public/musica.wav: «Noche de paz» (Gruber, 1818, dominio público)
sintetizada como caja de música con un pad suave y reverb. 29 s.
Uso: pip install numpy && python tools/make_music.py"""
import wave
import numpy as np

SR, DUR, BEAT = 44100, 29.0, 60 / 90
N = int(SR * DUR)
F = dict(C2=65.41, F2=87.31, G2=98.0, C3=130.81, G3=196.0, A3=220.0, B3=246.94, F3=174.61, C4=261.63, D4=293.66, E4=329.63,
         G4=392.0, A4=440.0, B4=493.88, C5=523.25, D5=587.33, E5=659.25, G5=783.99, C6=1046.5)

# (nota, duración en negras) — compás de 3 negras
MELODY = [("G4", 1.5), ("A4", .5), ("G4", 1), ("E4", 3),
          ("G4", 1.5), ("A4", .5), ("G4", 1), ("E4", 3),
          ("D5", 2), ("D5", 1), ("B4", 3),
          ("C5", 2), ("C5", 1), ("G4", 3),
          ("A4", 2), ("A4", 1), ("C5", 1.5), ("B4", .5), ("A4", 1),
          ("G4", 1.5), ("A4", .5), ("G4", 1), ("E4", 3)]
CHORDS = {"C": ["C3", "G3", "E4"], "G": ["G3", "B3", "D4"], "F": ["F3", "A3", "C4"]}
BARS = "CCCCGGCCFFCC"


def bell(f, dur):
    t = np.arange(int(SR * dur)) / SR
    s = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-d * t)
            for m, a, d in [(1, 1, 2.2), (2.0, .45, 3.5), (3.0, .2, 5), (4.2, .12, 7), (5.4, .06, 9)])
    return s * np.minimum(1, t / 0.004)


def put(buf, sig, at):
    i = int(at * SR)
    n = min(len(sig), len(buf) - i)
    if n > 0:
        buf[i:i + n] += sig[:n]


mono = np.zeros(N)
beat = 0.0
for note, d in MELODY:
    put(mono, bell(F[note], 3.0) * 0.55, beat * BEAT)
    beat += d
for b, c in enumerate(BARS):                       # pad de acordes
    ln = 3 * BEAT + 0.6
    t = np.arange(int(SR * ln)) / SR
    env = np.minimum(1, t / 0.5) * np.minimum(1, (ln - t) / 0.6)
    put(mono, sum(np.sin(2 * np.pi * F[n] * t) for n in CHORDS[c]) * env * 0.06, b * 3 * BEAT)
    root = {'C': 'C2', 'G': 'G2', 'F': 'F2'}[c]            # bajo suave
    put(mono, bell(F[root], 2.4) * 0.22, b * 3 * BEAT)
rs = np.random.default_rng(3)                       # destellos de campanillas
for tt in np.arange(2.0, 23.5, 0.9):
    put(mono, bell(F[str(rs.choice(['C5', 'D5', 'E5', 'G5', 'C6']))], 2.5) * 0.10, tt + rs.random() * 0.3)
t24 = beat * BEAT
for k, n in enumerate(["G5", "C6", "E5"]):                # campanada cuando se enciende la estrella (20,5 s)
    put(mono, bell(F[n], 3.5) * 0.3, 20.5 + k * 0.05)                                   # final: arpegio y acorde de resolución
for k, n in enumerate(["C5", "E5", "G5", "C6"]):
    put(mono, bell(F[n], 3.5) * 0.4, t24 + k * 0.28)
t = np.arange(int(SR * (DUR - t24))) / SR
put(mono, sum(np.sin(2 * np.pi * f * t) for f in [F["C3"], F["G3"], F["E4"], F["C5"]]) * np.minimum(1, t / 0.4) * 0.05, t24)

rng = np.random.default_rng(7)                      # reverb estéreo (ruido que decae)
ir_n = int(SR * 1.6)
decay = np.exp(-np.arange(ir_n) / SR * 3.2)
size = 1 << (N + ir_n).bit_length()
spec = np.fft.rfft(mono, size)
wet = [np.fft.irfft(spec * np.fft.rfft(rng.standard_normal(ir_n) * decay, size), size)[:N] for _ in range(2)]
out = np.stack([mono * 0.8 + wet[0] * 0.012, mono * 0.8 + wet[1] * 0.012], axis=1)
tt = np.arange(N) / SR
out *= (np.minimum(1, tt / 0.4) * np.minimum(1, (DUR - tt) / 1.8))[:, None]
out *= 0.85 / np.abs(out).max()

with wave.open("public/musica.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((out * 32767).astype("<i2").tobytes())
print("public/musica.wav listo")