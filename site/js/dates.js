// Dates in two calendars. A date is kept only as it was typed, in the calendar it was typed in;
// the other one is worked out here when it is needed. No page in here, so it can be tested on its own.
import { digits, norm } from './model.js';

/** Each date and the field that holds it in the Hijri calendar. */
export const DATES = { born: 'bornHijri', died: 'diedHijri', from: 'fromHijri', to: 'toHijri' };
const SIGN = { g: 'م', h: 'هـ' };
const MARKED = /\d\s*(?:ق\s*\.?\s*)?(?:هـ|ه|م)(?![\u0621-\u064A])/, ROUGHLY = /نحو|حوالي|حوالى|تقريبا|تقريب|قرابة|[~؟?]/g;

/** The Gregorian year a Hijri year starts in. Right for every year from 1112 to 1500 in the Umm al-Qura calendar. */
const startsIn = h => Math.floor(622.543 + (h - 1) * 0.970224);

/* ---------- whole dates ---------- */

const numbers = calendar => new Intl.DateTimeFormat(`en-u-ca-${calendar}-nu-latn`, { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' });
const hijri = numbers('islamic-umalqura');
function hijriOf(time) { const p = Object.fromEntries(hijri.formatToParts(time).map(x => [x.type, x.value])); return [Number(p.day), Number(p.month), parseInt(p.year, 10)]; }

const MONTHS = {
  g: [['يناير', 'كانون الثاني'], ['فبراير', 'شباط'], ['مارس', 'اذار'], ['ابريل', 'نيسان'], ['مايو', 'ايار'], ['يونيو', 'يونيه', 'حزيران'], ['يوليو', 'يوليه', 'تموز'], ['اغسطس', 'اب'], ['سبتمبر', 'ايلول'], ['اكتوبر', 'تشرين الاول'], ['نوفمبر', 'تشرين الثاني'], ['ديسمبر', 'كانون الاول']],
  h: [['محرم', 'المحرم'], ['صفر'], ['ربيع الاول'], ['ربيع الثاني', 'ربيع الاخر'], ['جمادى الاولى', 'جمادى الاول'], ['جمادى الاخرة', 'جمادى الثانية', 'جمادى الثاني'], ['رجب'], ['شعبان'], ['رمضان'], ['شوال'], ['ذو القعدة', 'ذي القعدة'], ['ذو الحجة', 'ذي الحجة']]
};
/** [day, month, year] from "12/3/1951", "1951-03-12" or "12 مارس 1951"; null for anything else. */
function wholeDate(s, calendar) {
  let m = s.match(/^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{3,4})$/); if (m) return [m[1], m[2], m[3]].map(Number);
  m = s.match(/^(\d{3,4})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})$/); if (m) return [m[3], m[2], m[1]].map(Number);
  m = s.match(/^(\d{1,2})\s+(\D+?)\s+(\d{3,4})$/); if (!m) return null;
  const month = MONTHS[calendar].findIndex(names => names.some(n => norm(n) === norm(m[2]))); return month < 0 ? null : [Number(m[1]), month + 1, Number(m[3])];
}
function convertDay([d, m, y], from) {
  if (from === 'g') {
    const time = Date.UTC(y, m - 1, d), back = new Date(time); if (y < 623 || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return '';
    return hijriOf(time).join('/');
  }
  if (y < 1 || m < 1 || m > 12) return '';
  const about = Date.UTC(startsIn(y), 0, 1); // the year starts somewhere in the year after this day
  for (let i = Math.max(0, Math.floor((m - 1) * 29.5) - 3); i < 740; i++) {
    const time = about + i * 864e5, [dd, mm, yy] = hijriOf(time); if (yy > y) return '';
    if (yy === y && mm === m && dd === d) { const g = new Date(time); return `${g.getUTCDate()}/${g.getUTCMonth() + 1}/${g.getUTCFullYear()}`; }
  }
  return '';
}

/* ---------- years ---------- */

/** The first and last years of the other calendar that share days with this one. */
function otherYears(y, from) {
  if (from === 'h') return [startsIn(y), startsIn(y + 1)];
  let first = Math.floor((y - 622.543) / 0.970224) - 1; while (startsIn(first + 1) < y) first++;
  let last = first; while (startsIn(last + 1) <= y) last++;
  return [first, last];
}

/**
 * The same date in the other calendar: "1951" gives "1370/1371", "12/3/1951" gives "4/6/1370".
 * '' when it cannot be worked out. from: 'g' or 'h', the calendar the text is in.
 */
export function convert(text, from) {
  const s = digits(text ?? '').trim(); if (!s || MARKED.test(s)) return '';
  const whole = wholeDate(s, from); if (whole) { const day = convertDay(whole, from); if (day) return day; }
  const bare = s.replace(ROUGHLY, ' ').trim(), rough = bare !== s;
  const years = (/^\d{1,2}$/.test(bare) ? [bare] : bare.match(/(?<!\d)\d{3,4}(?!\d)/g) || []).map(Number).filter(y => y > (from === 'g' ? 622 : 0)); if (!years.length) return '';
  const first = otherYears(Math.min(...years), from)[0], last = otherYears(Math.max(...years), from)[1];
  return (rough ? 'نحو ' : '') + (first === last ? first : last === first + 1 ? `${first}/${last}` : `${first}–${last}`);
}

const signed = (text, calendar) => /[\d٠-٩]/.test(text) && !MARKED.test(digits(text)) ? `${text} ${SIGN[calendar]}` : text;

/**
 * What to show for the date `key` of a person or a marriage: { text, original }. original is the date
 * as it was typed, when the text was worked out from it. Null when there is no date.
 */
export function dateIn(calendar, row, key) {
  const typed = { g: String(row[key] ?? ''), h: String(row[DATES[key]] ?? '') }, other = calendar === 'h' ? 'g' : 'h';
  if (typed[calendar]) return { text: signed(typed[calendar], calendar), original: '' };
  if (!typed[other]) return null;
  const made = convert(typed[other], other), as = signed(typed[other], other);
  return made ? { text: signed(made, calendar), original: as } : { text: as, original: '' };
}
