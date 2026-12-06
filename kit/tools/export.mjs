// Write script.md, subtitles.srt and TTS segment files from episode meta.
import fs from 'node:fs';
import path from 'node:path';

const t = (sec) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

function srtTime(sec) {
  const ms = Math.round(sec * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor((ms % 3600000) / 60000))}:${p(Math.floor((ms % 60000) / 1000))},${p(ms % 1000, 3)}`;
}

const LABELS = {
  zh: {
    heading: (m) => `# 第 ${m.num} 集 · ${m.title}${m.en ? `（${m.en}）` : ''}`,
    total: (d) => `- 总时长：${d}（无配音时按约 4.2 字/秒估算；配音后按真实音频重新对齐）`,
    count: (beats) => `- 旁白字数：${beats.reduce((a, b) => a + b.say.length, 0)} 字`,
    title: '片头',
    end: '片尾',
    show: '画面：',
  },
  en: {
    heading: (m) => `# Episode ${m.num} · ${m.title}`,
    total: (d) => `- Total length: ${d} (estimated before voice-over; re-timed to the real audio afterwards)`,
    count: (beats) => `- Narration: ${beats.reduce((a, b) => a + (b.say.match(/\S+/g) || []).length, 0)} words`,
    title: 'Title',
    end: 'End card',
    show: 'On screen: ',
  },
};

export function scriptMarkdown(meta) {
  const L = LABELS[meta.lang] || LABELS.zh;
  const beats = meta.scenes.flatMap((s) => s.beats);
  const lines = [L.heading(meta), '', L.total(t(meta.duration)), L.count(beats), ''];
  meta.scenes.forEach((sc, i) => {
    if (!sc.beats.some((b) => b.say)) return;
    lines.push(`## ${i}. ${sc.title || (sc.id === 'title' ? L.title : sc.id === 'end' ? L.end : sc.id)}  \`${t(sc.start)}–${t(sc.start + sc.duration)}\``, '');
    for (const b of sc.beats) {
      if (!b.say) continue;
      lines.push(`**[${t(b.start)}]** ${b.say}`);
      if (b.show) lines.push(`> ${L.show}${b.show}`);
      lines.push('');
    }
  });
  return lines.join('\n');
}

export function srt(meta) {
  return meta.subtitles.map((s, i) => `${i + 1}\n${srtTime(s.start)} --> ${srtTime(s.end)}\n${s.text}\n`).join('\n');
}

export function ttsSegments(meta) {
  const beats = meta.scenes.flatMap((s) => s.beats).filter((b) => b.say);
  return {
    episode: meta.id,
    title: meta.title,
    lang: meta.lang || 'zh',
    totalChars: beats.reduce((a, b) => a + b.say.length, 0),
    note: 'Generate one audio file per segment named <id>.mp3 into episodes/<ep>/audio/, then run tools/align-audio.mjs',
    segments: beats.map((b) => ({ id: b.id, text: b.say, estSeconds: +b.sayDur.toFixed(2) })),
  };
}

export function writeExports(dir, meta) {
  fs.writeFileSync(path.join(dir, 'script.md'), scriptMarkdown(meta));
  fs.writeFileSync(path.join(dir, 'subtitles.srt'), srt(meta));
  const seg = ttsSegments(meta);
  fs.writeFileSync(path.join(dir, 'tts_segments.json'), JSON.stringify(seg, null, 2));
  fs.writeFileSync(path.join(dir, 'tts_script.txt'), seg.segments.map((s) => s.text).join('\n'));
}
