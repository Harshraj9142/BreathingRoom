# Usage: python3 tools/heartbeat.py Assets/GeneratedSFX/Heartbeat.wav (no dependencies; synthesised, no samples)
# Synthesise a seamless heartbeat loop (lub-dub then rest) as 16-bit mono 44.1 kHz WAV.
import math, struct, wave, sys, random
SR = 44100
BPM = 88
LEN = 60.0 / BPM               # one beat cycle, seconds
N = int(SR * LEN)
out = [0.0] * N
random.seed(7)

def thump(start, f0, f1, dur, amp, tau):
    n0 = int(start * SR)
    n = int(dur * SR)
    phase = 0.0
    lp = 0.0
    for i in range(n):
        t = i / SR
        f = f0 + (f1 - f0) * (t / dur)
        phase += 2 * math.pi * f / SR
        env = (1 - math.exp(-t / 0.004)) * math.exp(-t / tau)
        # body + harmonics so small speakers carry it
        s = math.sin(phase) + 0.45 * math.sin(2 * phase) + 0.18 * math.sin(3 * phase)
        # a soft low-passed noise thud on the attack
        lp += 0.08 * (random.uniform(-1, 1) - lp)
        s += 0.6 * lp * math.exp(-t / 0.012)
        j = n0 + i
        if j < N:
            out[j] += amp * env * s

thump(0.000, 78, 52, 0.20, 1.00, 0.045)  # lub
thump(0.270, 96, 66, 0.16, 0.70, 0.032)  # dub

peak = max(abs(x) for x in out) or 1.0
gain = 10 ** (-6 / 20) / peak             # -6 dBFS peak
# the loop ends in silence; fade the last 5 ms anyway
fade = int(0.005 * SR)
for i in range(fade):
    out[N - 1 - i] *= i / fade
path = sys.argv[1]
with wave.open(path, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, x * gain)) * 32767)) for x in out))
print(path, N, "samples", round(LEN, 3), "s")
