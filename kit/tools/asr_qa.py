#!/usr/bin/env python
"""Transcribe every narration clip with Whisper and flag clips that don't match their text.

Catches what a duration check can't: TTS "babble" appended after the sentence, skipped
words, garbled or mispronounced passages.

    conda activate analysis
    python tools/asr_qa.py ep07-en ep08-en        # or: all-en / all; --full ignores the previous run
    python tools/asr_qa.py all --suspect 0.9       # only clips slower than 0.9x the episode median
    -> episodes/<ep>/audio/asr.json, flagged ids printed per episode
    -> then: node tools/tts.mjs ep07-en --redo id1,id2

Needs: pip install torch transformers  (and ffmpeg on PATH for mp3/aiff clips).

English uses openai/whisper-small.en, Chinese openai/whisper-small (language=zh).
"""
import json
import os
import re
import sys
import warnings
from difflib import SequenceMatcher

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROGRESS_EVERY = 8
FULL = '--full' in sys.argv  # re-transcribe every clip, ignoring the previous asr.json
# --suspect R: only transcribe clips spoken slower than R x the episode's median rate. Appended
# babble always makes a clip longer, so this finds it at a fraction of the cost (used for zh).
SUSPECT = float(sys.argv[sys.argv.index('--suspect') + 1]) if '--suspect' in sys.argv else None


def lang_of(ep):
    """The episode's own language as exported by check.mjs (an English course has ids like ep01), else the id suffix."""
    try:
        with open(os.path.join(ROOT, 'episodes', ep, 'tts_segments.json'), encoding='utf8') as f:
            lang = json.load(f).get('lang')
        if lang in ('zh', 'en'):
            return lang
    except (OSError, ValueError):
        pass
    return 'en' if ep.endswith('-en') else 'zh'


def episodes(args):
    all_eps = sorted(d for d in os.listdir(os.path.join(ROOT, 'episodes')) if re.fullmatch(r'[a-z]{2}\d\d(-en)?', d))
    if 'all' in args:
        return [e for e in all_eps if not e.endswith('-en')]
    if 'all-en' in args:
        return [e for e in all_eps if e.endswith('-en')]
    bad = [a for a in args if a not in all_eps]
    if bad:
        raise SystemExit(f'unknown episode(s): {", ".join(bad)}')
    return args


UNITS = {w: i for i, w in enumerate(
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen '
    'sixteen seventeen eighteen nineteen'.split())}
TENS = {w: 10 * (i + 2) for i, w in enumerate('twenty thirty forty fifty sixty seventy eighty ninety'.split())}
ORDINALS = {'fourth': 4, 'fifth': 5, 'sixth': 6, 'seventh': 7, 'eighth': 8, 'ninth': 9, 'tenth': 10,
            'twelfth': 12, 'fifteenth': 15, 'sixteenth': 16, 'eighteenth': 18, 'twentieth': 20, 'thirtieth': 30}


def numbers_to_digits(tokens):
    """['three', 'hundred', 'twenty', 'one', 'x'] -> ['321', 'x']: the script spells small numbers
    out, Whisper writes digits, and the two must compare equal."""
    out, val, cur, active = [], 0, 0, False

    def flush():
        nonlocal val, cur, active
        if active:
            out.append(str(val + cur))
        val, cur, active = 0, 0, False

    for t in tokens:
        if t in UNITS or t in TENS:
            n = UNITS.get(t, TENS.get(t))
            if active and cur >= 100 and cur % 100 == 0 and n < 100:
                cur += n  # three hundred | twenty
            elif active and cur % 100 >= 20 and cur % 10 == 0 and n < 10:
                cur += n  # twenty | one
            elif active and not (cur == 0 and val > 0):  # after "thousand", keep adding
                flush()  # "three two" is two numbers
                cur, active = n, True
            else:
                cur, active = n, True
        elif t == 'hundred' and active:
            cur = (cur or 1) * 100
        elif t == 'thousand' and active:
            val, cur = (val + (cur or 1)) * 1000, 0
        elif t in ORDINALS:
            flush()
            out.append(str(ORDINALS[t]))
        else:
            flush()
            out.append(t)
    flush()
    return out


def norm_en(s):
    s = s.lower().replace('-', ' ').replace('’', "'")
    s = re.sub(r'(?<=\d),(?=\d{3})', '', s)  # 50,257 -> 50257
    s = re.sub(r'(?<=\d)(st|nd|rd|th)\b', '', s)  # 20th -> 20
    # letters and digits split apart, so "w2" == "w two" and "w2w1x" == "w two w one x"
    return numbers_to_digits(re.findall(r"[a-z']+|\d+(?:\.\d+)?", s))


def spoken_words(tokens):
    """Rough count of spoken words: a long number like 3072 takes several words to say."""
    def words(t):
        if not t[0].isdigit():
            return 1
        if '.' in t:  # 0.6 -> "zero point six"
            return len(t)  # digits plus "point"
        return max(1, len(t) - 1)  # 3072 -> "three thousand seventy two"
    return sum(words(t) for t in tokens)


def norm_zh(s):
    return list(re.sub(r'[^一-鿿A-Za-z0-9]', '', s).lower())


def judge(ref, hyp, lang, seconds):
    """Return (flag_reason or '', ratio)."""
    r = norm_en(ref) if lang == 'en' else norm_zh(ref)
    h = norm_en(hyp) if lang == 'en' else norm_zh(hyp)
    if not r:
        return '', 1.0
    ratio = SequenceMatcher(None, r, h, autojunk=False).ratio()
    if lang == 'en':  # also compare letters only, so "backpropagation" == "back propagation"
        ratio = max(ratio, SequenceMatcher(None, ''.join(r), ''.join(h), autojunk=False).ratio())
    extra = len(h) - len(r)
    if lang == 'en':
        if extra > max(3, 0.25 * len(r)):
            return f'extra speech (+{extra} words)', ratio
        if ratio < 0.6:
            return f'mismatch (similarity {ratio:.2f})', ratio
        words = spoken_words(r)
        rate = words / max(seconds - 0.5, 0.1)  # ~0.5 s of leading/trailing silence per clip
        low = 1.3 if words >= 8 else 0.8  # short lines (titles, outros) are read more slowly
        if rate < low or rate > 4.8:
            return f'odd speaking rate ({rate:.1f} words/s)', ratio
    else:
        if extra > max(4, 0.3 * len(r)):
            return f'extra speech (+{extra} chars)', ratio
        # whisper-small writes traditional characters, digits and homophones for zh, so only a
        # very low similarity means something (ep00-01: every 0.35-0.5 case was a false alarm)
        if ratio < 0.25:
            return f'mismatch (similarity {ratio:.2f})', ratio
    return '', ratio


def load_asr(lang):
    warnings.filterwarnings('ignore')
    os.environ.setdefault('HF_HUB_DISABLE_PROGRESS_BARS', '1')  # keep pipeline logs readable
    os.environ.setdefault('TQDM_DISABLE', '1')
    import torch
    from transformers import pipeline
    from transformers.utils import logging as hf_logging
    hf_logging.set_verbosity_error()
    hf_logging.disable_progress_bar()
    dev = 'mps' if torch.backends.mps.is_available() else 'cpu'
    model = 'openai/whisper-small.en' if lang == 'en' else 'openai/whisper-small'
    # sequential + float32: batched or fp16 inference on MPS is ~10x slower / garbled (measured 2026-11-26)
    asr = pipeline('automatic-speech-recognition', model=model, device=dev, torch_dtype=torch.float32)
    kwargs = {} if lang == 'en' else {'generate_kwargs': {'language': 'zh', 'task': 'transcribe'}}
    return asr, kwargs


AUDIO_EXTS = ('wav', 'mp3', 'm4a', 'flac', 'ogg', 'aiff')


def clip_path(d, sid):
    for ext in AUDIO_EXTS:
        f = os.path.join(d, 'audio', f'{sid}.{ext}')
        if os.path.exists(f):
            return f
    return os.path.join(d, 'audio', f'{sid}.wav')


def wav_seconds(path):
    if path.endswith('.wav'):
        import wave
        try:
            with wave.open(path) as w:
                return w.getnframes() / w.getframerate()
        except wave.Error:
            pass
    import subprocess
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                         capture_output=True, text=True, check=True).stdout.strip()
    return float(out)


def relative_rates(items, lang):
    """Clip id -> speaking rate / the episode's median rate. Very short lines are left out of the
    median and never skipped (their rate is noisy)."""
    rates = {}
    for sid, text, f in items:
        units = len(norm_zh(text)) if lang == 'zh' else spoken_words(norm_en(text))
        if units >= (12 if lang == 'zh' else 8):
            rates[sid] = units / max(wav_seconds(f) - 0.5, 0.1)
    if not rates:
        return {}
    med = sorted(rates.values())[len(rates) // 2]
    return {sid: r / med for sid, r in rates.items()}


def run_episode(ep, asr, kwargs):
    lang = lang_of(ep)
    d = os.path.join(ROOT, 'episodes', ep)
    segs = json.load(open(os.path.join(d, 'tts_segments.json'), encoding='utf8'))['segments']
    items = [(s['id'], s['text'], clip_path(d, s['id'])) for s in segs]
    missing = [i for i, _, f in items if not os.path.exists(f)]
    items = [it for it in items if os.path.exists(it[2])]
    out_file = os.path.join(d, 'audio', 'asr.json')
    # Incremental: a clip whose WAV and text are unchanged since the last run keeps its transcript
    # (re-judged, so judge() changes still apply). After a --redo only the new clips are transcribed.
    previous = {} if FULL or not os.path.exists(out_file) else json.load(open(out_file, encoding='utf8'))
    results, reused, skipped = {}, 0, 0
    rel = relative_rates(items, lang) if SUSPECT else {}
    for k, (sid, text, f) in enumerate(items):
        sec = wav_seconds(f)
        st = os.stat(f)
        stamp = f'{st.st_size}:{st.st_mtime_ns}'
        old = previous.get(sid)
        if old and old.get('stamp') == stamp and old.get('ref') == text and old.get('asr') is not None:
            hyp, reused = old['asr'], reused + 1
        elif SUSPECT and rel.get(sid, 0) >= SUSPECT:
            results[sid] = {'flag': '', 'seconds': round(sec, 2), 'ref': text, 'asr': None, 'stamp': stamp,
                            'relative_rate': round(rel[sid], 2)}
            skipped += 1
            continue
        else:
            extra = {'return_timestamps': True} if sec > 29 else {}  # long-form decoding past 30 s
            hyp = asr(f, **kwargs, **extra)['text'].strip()
        flag, ratio = judge(text, hyp, lang, sec)
        results[sid] = {'flag': flag, 'similarity': round(ratio, 3), 'seconds': round(sec, 2), 'ref': text, 'asr': hyp, 'stamp': stamp}
        if (k + 1) % PROGRESS_EVERY == 0 or k + 1 == len(items):
            print(f'\r  {ep}: {k + 1}/{len(items)}', end='', flush=True)
    json.dump(results, open(out_file, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    flagged = {i: r for i, r in results.items() if r['flag']}
    note = (f', {len(missing)} missing' if missing else '') + (f' ({reused} unchanged, not re-transcribed)' if reused else '')
    note += f' ({skipped} at normal speed, not transcribed)' if skipped else ''
    print(f'\r  {ep}: {len(results)} clips, {len(flagged)} flagged' + note, flush=True)
    for sid, r in flagged.items():
        print(f'    {sid}: {r["flag"]}\n      text: {r["ref"][:140]}\n      heard: {r["asr"][:160]}', flush=True)
    if flagged:
        print(f'    redo: node tools/tts.mjs {ep} --redo {",".join(flagged)}', flush=True)
    return flagged


def main():
    args = [a for i, a in enumerate(sys.argv[1:]) if a not in ('--full', '--suspect') and sys.argv[i] != '--suspect']
    eps = episodes(args)
    if not eps:
        raise SystemExit(__doc__)
    total = 0
    for lang in ('en', 'zh'):
        group = [e for e in eps if lang_of(e) == lang]
        if not group:
            continue
        asr, kwargs = load_asr(lang)
        for ep in group:
            total += len(run_episode(ep, asr, kwargs))
    print(f'\n{total} clip(s) flagged')


if __name__ == '__main__':
    main()
