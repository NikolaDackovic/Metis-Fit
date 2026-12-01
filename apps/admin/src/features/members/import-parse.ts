import type { ImportMemberRow } from '@grit/validation';

/**
 * Reading a gym's member list from Excel or CSV, in the browser (the file never leaves the
 * computer as a file: only the mapped fields are sent). Headers are recognised in the admin's
 * languages; the owner can change any guess before checking.
 */
export const IMPORT_FIELDS = [
  'fullName',
  'firstName',
  'lastName',
  'email',
  'phone',
  'dateOfBirth',
  'plan',
  'validUntil',
  'note',
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];
export type Cell = string | number | boolean | Date | null | undefined;

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'dj')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .trim();

/** Header words per field (folded: no accents, lower case). Longer phrases are checked first. */
const SYNONYMS: Record<ImportField, string[]> = {
  fullName: [
    'ime i prezime',
    'ime prezime',
    'full name',
    'fullname',
    'name',
    'clan',
    'member',
    'имя и фамилия',
    'nombre completo',
    'nom complet',
    'nome completo',
  ],
  firstName: [
    'ime',
    'first name',
    'firstname',
    'given name',
    'vorname',
    'nombre',
    'prenom',
    'nome',
    'имя',
  ],
  lastName: [
    'prezime',
    'last name',
    'lastname',
    'surname',
    'family name',
    'nachname',
    'apellido',
    'apellidos',
    'nom',
    'cognome',
    'фамилия',
  ],
  email: [
    'email',
    'e mail',
    'mejl',
    'imejl',
    'mail',
    'correo',
    'courriel',
    'почта',
    'электронная почта',
  ],
  phone: [
    'telefon',
    'broj telefona',
    'mobilni',
    'mob',
    'tel',
    'phone',
    'mobile',
    'handy',
    'telefono',
    'telephone',
    'телефон',
  ],
  dateOfBirth: [
    'datum rodjenja',
    'rodjen',
    'rodjendan',
    'date of birth',
    'birth date',
    'birthday',
    'dob',
    'geburtsdatum',
    'fecha de nacimiento',
    'date de naissance',
    'data di nascita',
    'дата рождения',
  ],
  plan: [
    'paket',
    'clanarina',
    'vrsta clanarine',
    'plan',
    'membership',
    'package',
    'tarif',
    'abonnement',
    'tarifa',
    'abbonamento',
    'абонемент',
  ],
  validUntil: [
    'vazi do',
    'istice',
    'datum isteka',
    'do',
    'valid until',
    'expires',
    'expiry',
    'end date',
    'end',
    'gultig bis',
    'valido hasta',
    'valable jusqu',
    'scadenza',
    'действует до',
  ],
  note: [
    'napomena',
    'komentar',
    'note',
    'notes',
    'comment',
    'notiz',
    'nota',
    'remarque',
    'примечание',
  ],
};

/** Best field for each column (each field used once); null = not imported. */
export function guessMapping(headers: string[]): Array<ImportField | null> {
  const used = new Set<ImportField>();
  const out: Array<ImportField | null> = headers.map(() => null);
  // Exact matches first, then "contains", so "ime i prezime" never becomes just "ime".
  for (const exact of [true, false]) {
    headers.forEach((h, i) => {
      if (out[i]) return;
      const f = fold(h);
      if (!f) return;
      for (const field of IMPORT_FIELDS) {
        if (used.has(field)) continue;
        const hit = SYNONYMS[field].some((s) => (exact ? f === s : f.includes(s) && s.length > 2));
        if (hit) {
          out[i] = field;
          used.add(field);
          return;
        }
      }
    });
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** A date cell or text ("15.04.1995", "15/04/1995", "1995-04-15") as YYYY-MM-DD; else as typed. */
export function toIsoDate(v: Cell): string | undefined {
  if (v == null || v === '') return undefined;
  if (v instanceof Date && !Number.isNaN(v.getTime()))
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})\.?$/);
  if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  return s; // the API reports it as a bad date for this row
}

/** Excel drops a leading 0 from a number cell (064... → 64...): put it back. */
export function toPhone(v: Cell): string | undefined {
  if (v == null || v === '') return undefined;
  if (typeof v === 'number') {
    const d = String(Math.round(v));
    return d.startsWith('381') ? `+${d}` : `0${d}`;
  }
  return String(v).trim() || undefined;
}

const text = (v: Cell) => {
  if (v == null) return undefined;
  const s = (v instanceof Date ? toIsoDate(v) : String(v))?.trim();
  return s ? s : undefined;
};

/** The rows to send, from the sheet rows (without the header) and the chosen mapping. */
export function buildRows(rows: Cell[][], mapping: Array<ImportField | null>): ImportMemberRow[] {
  const col = (field: ImportField) => mapping.indexOf(field);
  return rows
    .filter((r) => r.some((c) => c != null && String(c).trim() !== ''))
    .map((r) => {
      const get = (f: ImportField) => (col(f) >= 0 ? r[col(f)] : undefined);
      let firstName = text(get('firstName'));
      let lastName = text(get('lastName'));
      const full = text(get('fullName'));
      if (full && (!firstName || !lastName)) {
        const parts = full.split(/\s+/);
        firstName ??= parts[0];
        lastName ??= parts.slice(1).join(' ') || undefined;
      }
      const row: ImportMemberRow = {
        firstName,
        lastName,
        email: text(get('email'))?.toLowerCase(),
        phone: toPhone(get('phone')),
        dateOfBirth: toIsoDate(get('dateOfBirth')),
        plan: text(get('plan')),
        validUntil: toIsoDate(get('validUntil')),
        note: text(get('note'))?.slice(0, 500),
      };
      // Only the fields that have a value (the API is strict about the shape, not about blanks).
      return Object.fromEntries(
        Object.entries(row).filter(([, v]) => v != null),
      ) as ImportMemberRow;
    });
}

/** Reads the first sheet of an .xlsx, or a .csv (comma or semicolon), as rows of cells. */
export async function readTable(file: File): Promise<Cell[][]> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    return (await readSheet(file)) as Cell[][];
  }
  const Papa = (await import('papaparse')).default;
  const textContent = await file.text();
  const parsed = Papa.parse<string[]>(textContent.replace(/^\uFEFF/, ''), {
    skipEmptyLines: 'greedy',
  });
  return parsed.data;
}

/** An example file to fill in (CSV opens in Excel). */
export const TEMPLATE_CSV =
  'Ime;Prezime;Email;Telefon;Datum rođenja;Paket;Važi do;Napomena\n' +
  'Petar;Petrović;petar@primer.rs;0641234567;15.04.1995;Mesečna;31.12.2026;\n';
