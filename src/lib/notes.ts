// Not defterinden yapıştırılan yazıyı film adlarına ayırır ve arama sonuçlarından doğru olanı seçer.
import { fold } from './titles';
import type { Hit } from './tmdb';

export interface Line { q: string; year: number }

/** "- [ ] 3) Inception (2010) 8/10" → { q: "Inception", year: 2010 } */
export function readLine(raw: string): Line | null {
  let s = raw
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\p{Extended_Pictographic}\u{fe0f}\u{200d}]/gu, ' ')
    .replace(/^\s*(?:[-–—*•·▪◦>+]+\s*)?(?:\[[ xX✓]?\]\s*|[☐☑✓✔]\s*)?(?:\d{1,3}\s*[.)]\s+|\d{1,3}\s+[-–]\s+)?/u, '')
    .replace(/\b\d{1,2}(?:[.,]\d)?\s*\/\s*10\b/g, ' ')
    .replace(/\b\d{1,2}\s*\.?\s*(?:sezon|season)\b.*$/i, ' ');
  // Başlık satırları: "İzlenecek filmler:"
  if (/:\s*$/.test(s)) return null;
  let year = 0;
  const y = s.match(/[([]\s*((?:19|20)\d\d)(?:\s*[-–]\s*(?:\d{4})?)?\s*[)\]]/) ?? s.match(/\S.*?[\s,-]+((?:19|20)\d\d)\s*$/);
  if (y) {
    year = Number(y[1]);
    s = y[0].startsWith('(') || y[0].startsWith('[') ? s.replace(y[0], ' ') : s.replace(/[\s,-]+\d{4}\s*$/, '');
  }
  s = s.replace(/[([]\s*(?:film|dizi|movie|series|belgesel|anime)?\s*[)\]]/gi, ' ').replace(/\s+/g, ' ').replace(/^["“'«\s]+|["”'»\s,;.…-]+$/g, '').trim();
  return /[\p{L}\p{N}]/u.test(s) ? { q: s, year } : null;
}

export function readNotes(text: string): Line[] {
  const seen = new Set<string>();
  return text.split(/\r?\n|;|\t/).flatMap((raw) => {
    const l = readLine(raw);
    const k = l && `${fold(l.q)}/${l.year}`;
    if (!l || !k || seen.has(k)) return [];
    seen.add(k);
    return [l];
  });
}

/** Satır olduğu gibi bulunamazsa denenecek parçalar: "Kış Uykusu - Nuri Bilge Ceylan" ya da "Dune, Arrival, Sicario" */
export function fallbacks(l: Line): { parts: Line[]; every: boolean } {
  if (l.q.includes(',')) return { parts: l.q.split(',').flatMap((p) => readLine(p) ?? []), every: true };
  const head = l.q.split(/\s+[-–—|/]\s+|\s*[(:[]/)[0].trim();
  return { parts: head && head !== l.q ? [{ q: head, year: l.year }] : [], every: false };
}

/** En uygun sonuç başa gelir: önce yılı tutan, sonra adı birebir aynı olan, sonra TMDB'nin sırası */
export function rankHits(l: Line, hits: Hit[]): Hit[] {
  const want = fold(l.q);
  const points = (h: Hit) => (l.year && Math.abs(h.year - l.year) <= 1 ? 2 : 0) + (fold(h.name) === want || fold(h.original) === want ? 1 : 0);
  return hits.map((h, i) => ({ h, i, p: points(h) })).sort((a, b) => b.p - a.p || a.i - b.i).map(({ h }) => h);
}
