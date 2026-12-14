/* ==========================================================================
   Icons — Font Awesome Free via CDN (css/all.min.css loaded in index.html).
   Never put emoji in markup: Mekholi (the UI font) has no emoji glyphs.
   ========================================================================== */

/* emoji values stored by the first release in subjects.icon → FA names */
const EMOJI_ICON: Record<string, string> = {
  '\u{1F4DA}': 'book-open',
  '\u{1F9E0}': 'brain',
  '\u{1F4DD}': 'file-pen',
  '\u{2B50}': 'star',
  '\u{1F4CA}': 'chart-simple',
  '\u{2795}': 'circle-plus',
  '\u{1F3E0}': 'house',
  '\u{1F393}': 'graduation-cap',
  '\u{1F310}': 'globe',
  '\u{26A1}': 'bolt',
  '\u{1F5A5}': 'desktop',
  '\u{1F50C}': 'plug',
  '\u{1F6E0}': 'sliders',
  '\u{1F4A1}': 'lightbulb',
  '\u{1F4D6}': 'book-open',
  '\u{1F3EB}': 'school',
};

export function iconName(subject?: { icon?: string } | null): string {
  const raw = (subject && subject.icon) || '';
  return EMOJI_ICON[raw] || (/^[a-z0-9-]+$/.test(raw) ? raw : 'book-open');
}

export function tierStars(t?: string): string {
  const n = ({ top: 3, high: 2, normal: 1 } as Record<string, number>)[t || ''] || 1;
  return '<i class="fa-solid fa-star"></i>'.repeat(n) + '<i class="fa-regular fa-star"></i>'.repeat(3 - n);
}
