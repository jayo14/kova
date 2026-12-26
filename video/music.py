"""Writes the intro's original soundtrack and sound effects (120 BPM, 16 bars)."""

import pathlib
import wave

import numpy as np

SR = 44100
BEAT = SR // 2  # 120 BPM, which is 15 video frames at 30 fps
BEATS = 64
OUT = pathlib.Path(__file__).parent / "public"
rng = np.random.default_rng(7)
mix = np.zeros(BEATS * BEAT + SR)


def t(seconds):
    return np.arange(int(seconds * SR)) / SR


def add(sound, beat, gain=1.0):
    start = int(beat * BEAT)
    end = min(start + len(sound), len(mix))
    mix[start:end] += sound[: end - start] * gain


def note(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def kick():
    x = t(0.3)
    return np.sin(2 * np.pi * (48 * x + 90 * (1 - np.exp(-x * 30)) / 30)) * np.exp(-x * 11)


def noise(seconds, decay, smooth=1):
    x = t(seconds)
    n = rng.standard_normal(len(x))
    n = n - np.convolve(n, np.ones(8) / 8, "same")  # take out the low end
    if smooth > 1:
        n = np.convolve(n, np.ones(smooth) / smooth, "same")
    return n * np.exp(-x * decay)


def pluck(midi, seconds=0.5, decay=7.0):
    x = t(seconds)
    f = note(midi)
    body = np.sin(2 * np.pi * f * x) + 0.35 * np.sin(4 * np.pi * f * x) + 0.12 * np.sin(6 * np.pi * f * x)
    return body * np.exp(-x * decay) * np.minimum(1, x * 300)


def pad(midis, seconds):
    x = t(seconds)
    sound = sum(np.sin(2 * np.pi * note(m) * x) + np.sin(2 * np.pi * note(m) * 1.004 * x) for m in midis)
    fade = np.minimum(1, np.minimum(x / 0.25, (seconds - x) / 0.25))
    return sound * fade / (2 * len(midis))


# Fmaj7, Em7, Dm7, Cmaj7: one chord per bar.
CHORDS = [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [60, 64, 67, 71]]
ROOTS = [41, 40, 38, 36]
MELODY = [(0, 81), (0.75, 79), (1.5, 76), (2.5, 72), (3, 76)]

for bar in range(16):
    start = bar * 4
    chord = CHORDS[bar % 4]
    full = 4 <= bar < 14
    add(pad(chord, 2.0), start, 0.16)
    for offset in (0, 1.5, 2.5):
        add(sum(pluck(m, 0.45) for m in chord) / 4, start + offset, 0.28)
    for beat in range(4):
        if bar >= 2 and bar < 15:
            add(kick(), start + beat, 0.75 if full else 0.45)
        if bar >= 1:
            add(noise(0.05, 90), start + beat + 0.5, 0.09)
        if full and beat % 2 == 1:
            add(noise(0.18, 28, 3), start + beat, 0.3)
    if bar >= 2 and bar < 15:
        for offset, length in ((0, 0.45), (0.75, 0.2), (2, 0.45), (3.5, 0.2)):
            add(pluck(ROOTS[bar % 4], length, 3.5), start + offset, 0.42)
    if full and bar % 2 == 0:
        for offset, midi in MELODY:
            add(pluck(midi, 0.6, 6), start + offset, 0.14)
    if bar in (3, 13):  # a rising hiss into the next section
        x = t(2.0)
        add(noise(2.0, 0, 2) * (x / 2.0) ** 3, start, 0.16)

add(sum(pluck(m, 1.6, 2.2) for m in CHORDS[3]) / 4, 62, 0.6)


def save(name, sound, peak=0.89):
    data = (sound / np.max(np.abs(sound)) * peak * 32767).astype(np.int16)
    with wave.open(str(OUT / name), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(SR)
        out.writeframes(data.tobytes())


track = np.tanh(mix[: BEATS * BEAT] * 1.1)
tail = int(1.0 * SR)
track[-tail:] *= np.linspace(1, 0, tail)
save("music.wav", track)
save("click.wav", noise(0.035, 160, 2) + pluck(96, 0.035, 90), 0.5)
save("key.wav", noise(0.02, 260, 3), 0.25)
x = t(0.5)
save("buzz.wav", np.sign(np.sin(2 * np.pi * 110 * x)) * np.sin(2 * np.pi * 9 * x).clip(0) * np.exp(-x * 4), 0.35)
save("chime.wav", pluck(84, 0.9, 4) + np.pad(pluck(91, 0.8, 4), (int(0.1 * SR), 0)), 0.45)
