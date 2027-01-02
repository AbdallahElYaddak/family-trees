// Phone numbers and links. The sheet keeps one in a line, then " | " and a label when it has one.
import { digits } from './model.js';

export const readList = text => String(text ?? '').split('\n').map(x => { const at = x.indexOf('|'); return { value: (at < 0 ? x : x.slice(0, at)).trim(), label: at < 0 ? '' : x.slice(at + 1).trim() }; }).filter(x => x.value);
export const writeList = list => list.map(x => ({ value: x.value.trim(), label: x.label.replaceAll('|', ' ').trim() })).filter(x => x.value).map(x => x.value + (x.label ? ` | ${x.label}` : '')).join('\n');

/** Whether the script would keep it: a value typed by hand in a sheet may be anything. */
export const fits = (key, v) => key === 'phones' ? /^[+(]{0,2}\d[\d ().\/-]{2,28}$/.test(digits(v).replace(/\s+/g, ' ')) : /^https?:\/\/[^\s|<>"]{1,500}$/i.test(v);

const bare = phone => { const s = digits(phone).trim(); return /^[+(]{0,2}\d[\d\s()./-]+$/.test(s) ? s.replace(/[^\d+]/g, '') : ''; };
/** An address that calls the number, or '' when what is written is not one. */
export const callLink = phone => { const s = bare(phone); return s.length > 2 ? `tel:${s}` : ''; };
/** WhatsApp needs the country's code, so a number without one has no link. */
export const whatsappLink = phone => { const m = /^(?:\+|00)([1-9]\d{6,14})$/.exec(bare(phone)); return m ? `https://wa.me/${m[1]}` : ''; };
/** A web address that may be opened, or ''. */
export const safeLink = link => { try { const u = new URL(link); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
export const siteName = link => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return link; } };
/** What someone typed or pasted, as a whole address. */
export const wholeLink = s => { s = s.trim(); return s && !/^[a-z][a-z\d+.-]*:/i.test(s) ? `https://${s}` : s; };
