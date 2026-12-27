import { SECTIONS, SECTION_NAMES, TRACK_INFO, noteName, type Pattern, type Project, type Section, type Track } from './engine/sequencer.ts';

export function esc(s: unknown): string {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
export function checksHTML(checks: { label: string; done: boolean }[]): string {
  return `<ul class="checks">${checks.map(c => `<li class="${c.done ? 'done' : ''}"><span class="check-icon">${c.done ? '✓' : '○'}</span><span>${esc(c.label)}</span></li>`).join('')}</ul>`;
}
export function gridHTML(p: Project, section: Section, tracks: readonly Track[], scope: 'studio' | 'lesson', targets: { track: Track; steps: number[] }[] = []): string {
  const pattern: Pattern = p.sections[section];
  let html = '<div class="sequencer"><div class="seq-row seq-head"><div class="track-label">Beat</div>';
  for (let i = 0; i < 16; i++) html += `<div class="count ${i % 4 === 0 ? 'main-count' : ''}" data-col="${i}">${i % 4 === 0 ? i / 4 + 1 : i % 2 === 0 ? '&amp;' : '·'}</div>`;
  html += '</div>';
  for (const t of tracks) {
    const info = TRACK_INFO[t];
    html += `<div class="seq-row" style="--track:${info.color}"><button class="track-label" data-act="select-track" data-track="${t}" data-scope="${scope}" title="Play ${info.name}"><span class="dot"></span>${info.name}</button>`;
    for (let i = 0; i < 16; i++) {
      const cell = pattern[t][i];
      const target = targets.some(x => x.track === t && x.steps.includes(i));
      const label = cell && (t === 'bass' || t === 'synth' || t === 'piano') ? (cell.length > 1 ? '♪♪' : noteName(cell[0])) : '';
      html += `<button class="step ${cell ? 'on' : ''} ${Math.floor(i / 4) % 2 ? 'alt' : ''} ${target ? 'target' : ''}" data-act="step" data-scope="${scope}" data-track="${t}" data-step="${i}" aria-label="${info.name} step ${i + 1}" aria-pressed="${!!cell}"><span>${label}</span></button>`;
    }
    html += '</div>';
  }
  return html + '</div>';
}
export function mixerHTML(p: Project, scope: 'studio' | 'lesson'): string {
  return `<div class="mixer">${(Object.keys(TRACK_INFO) as Track[]).map(t => {
    const m = p.mixer[t], info = TRACK_INFO[t];
    return `<div class="mix-row" style="--track:${info.color}">
      <span class="mix-name"><span class="dot"></span>${info.name}</span>
      <input type="range" min="0" max="100" value="${Math.round(m.volume * 100)}" data-input="mix" data-scope="${scope}" data-track="${t}" aria-label="${info.name} volume">
      <output>${Math.round(m.volume * 100)}</output>
      <button class="mini ${m.mute ? 'active' : ''}" data-act="mute" data-scope="${scope}" data-track="${t}" aria-label="Mute ${info.name}" aria-pressed="${m.mute}">M</button>
      <button class="mini ${m.solo ? 'active' : ''}" data-act="solo" data-scope="${scope}" data-track="${t}" aria-label="Solo ${info.name}" aria-pressed="${m.solo}">S</button>
    </div>`;
  }).join('')}</div>`;
}
export function sectionTabs(current: Section, scope = 'studio'): string {
  return `<div class="segmented">${SECTIONS.map(s => `<button class="${s === current ? 'active' : ''}" data-act="section" data-section="${s}" data-scope="${scope}">${SECTION_NAMES[s]}</button>`).join('')}</div>`;
}
export function rangeHTML(label: string, input: string, value: number, min: number, max: number, step = 1, display = String(value), extra = ''): string {
  return `<label class="control"><span class="control-top"><span>${label}</span><output>${display}</output></span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-input="${input}" aria-label="${label}" ${extra}></label>`;
}
