// TTS-only pronunciation fixes. Applied to the text sent to the TTS engine; subtitles and
// scripts keep the normal spelling. Every English entry was checked by transcribing MiMo's
// output with Whisper (2026-11-26): the plain spelling was misread, the respelling was not.
const EN = [
  [/\bKV\b/g, 'K V'], // "kivi cache"
  [/\bGRPO\b/g, 'G-R-P-O'], // "grato"
  [/\bGPT\b/g, 'G-P-T'], // GPT-2 → G-P-T-2 (ChatGPT is left alone)
  [/\btanh\b/g, 'tanch'], // "tan"
  [/\bSwiGLU\b/g, 'Swish G L U'],
  [/\bGeGLU\b/g, 'G E G L U'],
  [/\bGELU\b/g, 'G E L U'], // "glue"
  [/\bAdamW\b/g, 'Adam W'],
  [/μP|\bmuP\b|\bmu P\b|\bmu-P\b/g, 'mew pee'], // "Moby", "Milpii"
  [/\bViT\b/g, 'V I T'],
  [/\bMoE\b/g, 'M O E'],
  [/\bvLLM\b/g, 'v L L M'],
  [/\bGPipe\b/g, 'Gee-pipe'], // "sheepheaf"
  [/\bPhi\b/g, 'fye'], // "feel"
  [/\bell\b/g, 'L'], // the symbol ℓ spelled out
  [/\bReLU\b/g, 'ray-loo'], // otherwise read inconsistently
  [/\bLLaVA\b/g, 'Lava'], // "Alavi"
  [/\bM-RoPE\b/g, 'em-rope'], // "harm rope"
  [/\bSigLIP\b/g, 'Sig-lip'], // "sicklip"
  [/\bQwen(\d(?:\.\d)?)-VL\b/g, 'Qwen $1 V L'], // "Quinn 245"
  [/-VL\b/g, ' V L'],
  [/\bRLOO\b/g, 'R-L-O-O'],
  [/\bGRU(s?)\b/g, 'G-R-U$1'], // "grew"
  [/\bNeXT\b/g, 'Next'],
  [/\bInternVL\b/g, 'Intern V L'],
  [/\bAnyRes\b/g, 'any-res'],
  [/\bCLS\b/g, 'C-L-S'],
  [/\bchi\b/gi, 'kai'], // chi-squared: "cheese-squared"
  [/\biso-FLOP\b/g, 'eye-so-flop'], // "ISO FLUP"
  [/\bDr\. (?=G-R-P-O|GRPO)/g, 'Doctor '], // "Dr. GRPO" came back with a repeated, garbled tail
];

const RULES = { en: EN, zh: [] };

/** Text to send to TTS for a narration line in `lang`. */
export function forTTS(text, lang = 'zh') {
  return (RULES[lang] || []).reduce((t, [re, rep]) => t.replace(re, rep), String(text));
}
