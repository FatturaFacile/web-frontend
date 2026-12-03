import { describe, expect, it } from 'vitest';
import { COUNTRY_CODES, countryOptions } from './countries.util';

describe('countryOptions', () => {
  it('lists every ISO code once with Switzerland and Italy first', () => {
    const options = countryOptions('en');

    expect(options).toHaveLength(COUNTRY_CODES.length);
    expect(new Set(options.map((option) => option.code)).size).toBe(COUNTRY_CODES.length);
    expect(options.slice(0, 2).map((option) => option.code)).toEqual(['CH', 'IT']);
    expect(options[0]?.priority).toBe(true);
  });

  it('names the countries in the requested language', () => {
    const italian = countryOptions('it').find((option) => option.code === 'DE');

    expect(italian?.label).toContain('DE');
    expect(italian?.label.toLowerCase()).toContain('germania');
  });

  it('falls back to the code for an unsupported language tag', () => {
    expect(countryOptions('not a language').find((option) => option.code === 'FR')?.label).toContain('FR');
  });
});
