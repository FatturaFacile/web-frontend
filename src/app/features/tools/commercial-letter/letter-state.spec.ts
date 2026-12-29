import { describe, expect, it } from 'vitest';
import type { LetterCatalog } from '@core/models/tool-documents.model';
import {
  hasOwnText,
  initialLetterState,
  letterInput,
  restoreLetterState,
  translatedLetter,
} from './letter-state';

const italian: LetterCatalog = {
  salutation: 'Buongiorno,',
  closing: 'Saluti',
  templates: [
    { id: 'a', subject: 'Oggetto', body: 'Testo', salutation: 'Egregio,', closing: 'Saluti' },
  ],
};
const german: LetterCatalog = {
  salutation: 'Guten Tag',
  closing: 'Grüsse',
  templates: [
    { id: 'a', subject: 'Betreff', body: 'Text', salutation: 'Geehrter', closing: 'Grüsse' },
  ],
};

const state = () => initialLetterState('2026-12-28');

describe('letter state', () => {
  it('asks for nothing before a recipient or a text is entered', () => {
    expect(letterInput(state(), 'it')).toBeNull();
    expect(letterInput({ ...state(), body: 'x' }, 'it')?.language).toBe('it');
  });

  it('knows the text of the user from a template', () => {
    expect(hasOwnText(state(), italian)).toBe(false);
    expect(hasOwnText({ ...state(), subject: 'Oggetto', body: 'Testo' }, italian)).toBe(false);
    expect(hasOwnText({ ...state(), body: 'Mio' }, italian)).toBe(true);
    expect(hasOwnText({ ...state(), body: 'Mio' }, null)).toBe(true);
  });

  it('translates a template and the default formulas', () => {
    const letter = {
      ...state(),
      subject: 'Oggetto',
      body: 'Testo',
      salutation: 'Egregio,',
      closing: 'Saluti',
    };

    expect(translatedLetter(letter, italian, german)).toEqual({
      subject: 'Betreff',
      body: 'Text',
      salutation: 'Geehrter',
      closing: 'Grüsse',
    });
  });

  it('keeps what the user wrote', () => {
    const letter = { ...state(), body: 'Mio', salutation: 'Ciao', closing: 'A presto' };

    expect(translatedLetter(letter, italian, german)).toEqual({});
    expect(translatedLetter({ ...letter, salutation: 'Buongiorno,' }, italian, german)).toEqual({
      salutation: 'Guten Tag',
    });
  });

  it('restores only values of the right kind', () => {
    const restored = restoreLetterState(state(), {
      window: 'top',
      logo: 'x',
      recipient: { name: 'Anna' },
      subject: 3,
    });

    expect(restored.window).toBe('right');
    expect(restored.logo).toBe('');
    expect(restored.recipient.name).toBe('Anna');
    expect(restored.subject).toBe('');
  });
});
