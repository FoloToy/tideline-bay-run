"""Render 'The Moonlit Dais', an original 32-bar duel score. Requires NumPy and ffmpeg."""
from pathlib import Path
import subprocess
from functools import lru_cache
import numpy as np

RATE = 44100
BEAT = 60 / 128
TAU = 2 * np.pi
rng = np.random.default_rng(614)
duration = round(128 * BEAT * RATE)
mix = np.zeros((duration, 2), dtype=np.float32)


def place(beat, signal, volume, pan=0):
    # Wrap all releases into the intro so that reverb and pickup notes loop.
    i = round(beat * BEAT * RATE) % duration
    out = signal[:, None] * volume * np.sqrt([1 - pan, 1 + pan])
    n = min(len(out), duration - i)
    mix[i:i+n] += out[:n]
    if n < len(out):
        mix[:len(out)-n] += out[n:]


@lru_cache(None)
def tone(voice, note, beats):
    freq = 440 * 2 ** ((note - 69) / 12)
    length = BEAT * beats
    tail = {"glass": 1.45, "harp": .58, "bow": .12, "choir": .82, "bass": .18}[voice]
    t = np.arange(int(RATE * (length + tail))) / RATE
    phase = TAU * freq * t
    attack = {"glass": .004, "harp": .006, "bow": .022, "choir": .22, "bass": .012}[voice]
    env = np.minimum(t / attack, 1) * np.square(np.clip((length + tail - t) / tail, 0, 1))
    if voice == "glass":
        x = sum(np.sin(phase * ratio) * amp * np.exp(-speed * t)
                for ratio, amp, speed in [(1, 1, 2.2), (2.006, .34, 4), (3.93, .15, 6), (5.2, .09, 17)])
    elif voice == "harp":
        x = sum(np.sin(phase * h) * np.exp(-(4 + h*1.6) * t) / h for h in range(1, 7))
    elif voice in ("bow", "choir"):
        vibrato = .16 * np.sin(TAU * 4.85 * t) * np.minimum(3*t, 1)
        x = np.zeros_like(t)
        for offset in (-.004, 0, .0036):
            p = phase * (1+offset) + vibrato
            for h in range(1, 9):
                x += np.sin(h*p + .7*h) / (3 * h**(1.28 if voice == "bow" else 1.66))
        if voice == "bow":
            x *= .6 + .5*np.exp(-10*t)
    else:
        x = np.sin(phase) + .33*np.sin(2*phase) + .18*np.sin(3*phase)*np.exp(-4*t)
    return (x * env).astype(np.float32)


def note(beat, instrument, pitch, length, level, pan=0):
    place(beat, tone(instrument, pitch, length), level, pan)


def drum(beat, freq=56, power=1):
    t = np.arange(int(.59*RATE))/RATE
    p = TAU * freq * (t + .025*(1-np.exp(-62*t)))
    skin = np.sin(p) + .32*np.sin(1.52*p) + .18*np.sin(2.07*p)
    click = .19 * rng.normal(size=len(t)) * np.exp(-100*t)
    place(beat, (skin*np.exp(-8*t) + click)*np.minimum(450*t, 1), .52*power)


def brush(beat, level, seconds, pan, rise=False):
    t = np.arange(int(RATE*seconds))/RATE
    noise = rng.normal(size=len(t)+1)
    x = np.diff(noise) * np.exp(-5*t/seconds) * np.minimum(300*t,1)
    place(beat, x[::-1] if rise else x, level, pan)


# D minor with a raised leading tone on the dominant. The last eight bars
# answer the opening phrase an octave lower before the turnaround.
chords = [(38,57,62,65),(34,58,62,65),(41,57,60,65),(36,55,60,64),
          (31,55,58,62),(34,53,58,62),(33,52,57,62),(33,52,57,61)]
motif = [
    [(0,74),(.75,77),(1.5,81),(2.5,76),(3,77)],
    [(.5,74),(1.5,70),(2.5,72),(3.5,74)],
    [(0,69),(1,72),(1.5,77),(2.5,79),(3.5,81)],
    [(.5,79),(2,76),(3,72)],
    [(0,70),(.75,74),(1.5,79),(2.5,77),(3,74)],
    [(.5,77),(1,74),(1.75,70),(3,65)],
    [(0,69),(1,76),(1.5,74),(2,69),(3,64)],
    [(.5,73),(1,76),(2,81),(3.25,79),(3.5,76),(3.75,73)]
]
for bar in range(32):
    start, section, j = 4*bar, bar//8, bar % 8
    root, *chord = chords[j]
    quiet = section == 2 and j < 4
    for k,pitch in enumerate(chord):
        note(start+.025*k, "choir", pitch, 3.9, .134, (k-1)*.57)
    for n in range(8):
        pos = start + n/2
        if not quiet or n % 2 == 0:
            pitch = [root+12,chord[0],chord[1],chord[0],root+12,chord[2],chord[1],chord[0]][n]
            note(pos, "bow", pitch, .29, .23 if n in (0,3,6) else .145, -.29)
        if section in (1,3) or n in (1,4,7):
            note(pos+.01, "harp", chord[(n+j)%3]+12, .5, .107, .44)
        if not quiet:
            brush(pos+.01, .009 if n%2 == 0 else .015, .094, .4)
    for offset, length, interval in [(0,1.27,0),(1.5,.35,12),(2,.77,0),(3.25,.45,7)]:
        if not quiet or offset==0:
            note(start+offset, "bass", root+interval, length, .32)
    if not quiet:
        for offset, power in [(0,1),(1.5,.4),(2.75,.74)]:
            drum(start+offset, 53, power)
        for offset in (1,3):
            drum(start+offset, 152, .33)
            brush(start+offset, .045, .24, -.17)
    if j in (3,7):
        for k in range(3 if j == 7 else 1):
            drum(start+3.25+.25*k, 120-18*k, .4+.1*k)
    if j == 0:
        brush(start, .05, 1.3, .48)
        brush(start-2, .034, BEAT*2, -.35, True)
    for k,(offset, pitch) in enumerate(motif[j]):
        if section == 1 and k%2: continue
        if quiet and k != 0: continue
        note(start+offset,"glass",pitch+(12 if section == 1 else 0),.63,.085 if k else .115, .2)
        if section == 3:
            note(start+offset, "bow", pitch-12, .49, .17, -.4)

# Short stereo reflections and a dotted eighth echo, with a circular tail.
wet = mix.copy()
for i,delay in enumerate([.037,.061,.087,.119,.164,.211,.75*BEAT,1.5*BEAT]):
    wet += (.103 if i < 6 else .068)*np.roll(mix[:,::-1] if i%2 else mix, round(delay*RATE), axis=0)
audio = np.tanh(.8*wet)
target = Path(__file__).resolve().parents[1]/"site/dist/magic/moonlit-dais.mp3"
subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-f","f32le","-ar",str(RATE),
                "-ac","2","-i","pipe:0","-af","loudnorm=I=-16:TP=-1.8:LRA=7","-ar",str(RATE),"-b:a","128k",
                "-metadata","title=The Moonlit Dais","-metadata","artist=Folo Magic Academy",str(target)],
               input=audio.astype("<f4").tobytes(),check=True)
print(target.name, target.stat().st_size, "bytes")
