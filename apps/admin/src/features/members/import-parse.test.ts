import { describe, expect, it } from 'vitest';
import { buildRows, guessMapping, toIsoDate, toPhone } from './import-parse';

describe('reading a member list', () => {
  it('recognises columns in Serbian (with or without accents) and English', () => {
    expect(
      guessMapping([
        'Ime i prezime',
        'E-mail',
        'Mobilni',
        'Datum rođenja',
        'Paket',
        'Važi do',
        'X',
      ]),
    ).toEqual(['fullName', 'email', 'phone', 'dateOfBirth', 'plan', 'validUntil', null]);
    expect(guessMapping(['First name', 'Last name', 'Phone', 'Vazi do'])).toEqual([
      'firstName',
      'lastName',
      'phone',
      'validUntil',
    ]);
  });

  it('turns dates and phone numbers into what the API expects', () => {
    expect(toIsoDate('15.04.1995')).toBe('1995-04-15');
    expect(toIsoDate('5/4/1995')).toBe('1995-04-05');
    expect(toIsoDate(new Date(2026, 11, 31))).toBe('2026-12-31');
    expect(toIsoDate('sutra')).toBe('sutra'); // reported as a bad date by the API
    expect(toPhone(641234567)).toBe('0641234567'); // Excel dropped the leading zero
    expect(toPhone(381641234567)).toBe('+381641234567');
  });

  it('splits a full name and skips empty rows', () => {
    const rows = buildRows(
      [
        ['Petar Petrović', 'PETAR@PRIMER.RS', null],
        [null, null, null],
        ['Ana', null, 641112223],
      ],
      ['fullName', 'email', 'phone'],
    );
    expect(rows).toEqual([
      { firstName: 'Petar', lastName: 'Petrović', email: 'petar@primer.rs' },
      { firstName: 'Ana', phone: '0641112223' },
    ]);
  });
});
