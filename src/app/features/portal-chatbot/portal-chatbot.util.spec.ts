import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { chatMessage } from './portal-chatbot.fixtures';
import {
  apiErrorMessage,
  CHAT_DEFAULT_COLOR,
  languageOf,
  lastSequence,
  mergeMessages,
  priorityColor,
  safeColor,
  safeUrl,
  sentimentTone,
  slaMinutesLeft,
} from './portal-chatbot.util';

describe('languageOf', () => {
  it('maps the Swiss and Italian locales to their language', () => {
    expect(languageOf('it-CH')).toBe('it');
    expect(languageOf('it-IT')).toBe('it');
    expect(languageOf('de-CH')).toBe('de');
    expect(languageOf('fr-CH')).toBe('fr');
    expect(languageOf('en')).toBe('en');
  });
});

describe('mergeMessages', () => {
  it('keeps the conversation ordered by sequence without duplicates', () => {
    const merged = mergeMessages(
      [chatMessage(1), chatMessage(2)],
      [chatMessage(2), chatMessage(3)],
    );

    expect(merged.map((message) => message.sequence)).toEqual([1, 2, 3]);
    expect(lastSequence(merged)).toBe(3);
  });

  it('answers 0 for an empty conversation', () => {
    expect(lastSequence([])).toBe(0);
  });
});

describe('apiErrorMessage', () => {
  it('prefers the first validation error, then the problem detail, then the message', () => {
    expect(
      apiErrorMessage(
        new HttpErrorResponse({ error: { errors: { message: ['too long'] }, detail: 'd' } }),
      ),
    ).toBe('too long');
    expect(apiErrorMessage(new HttpErrorResponse({ error: { detail: 'd', message: 'm' } }))).toBe(
      'd',
    );
    expect(apiErrorMessage(new HttpErrorResponse({ error: { message: 'm' } }))).toBe('m');
  });

  it('answers null for anything that is not an HTTP error', () => {
    expect(apiErrorMessage(new Error('x'))).toBeNull();
    expect(apiErrorMessage(null)).toBeNull();
  });
});

describe('safeUrl', () => {
  it('accepts only absolute http(s) links', () => {
    expect(safeUrl('https://tracking.example/abc')).toBe('https://tracking.example/abc');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('/relative')).toBeNull();
    expect(safeUrl(null)).toBeNull();
  });
});

describe('safeColor', () => {
  it('keeps a #rrggbb colour and replaces anything else with the default', () => {
    expect(safeColor('#12abEF')).toBe('#12abEF');
    expect(safeColor('red; background:url(x)')).toBe(CHAT_DEFAULT_COLOR);
    expect(safeColor(undefined)).toBe(CHAT_DEFAULT_COLOR);
  });
});

describe('sentimentTone and priorityColor', () => {
  it('draws the traffic light of a sentiment score', () => {
    expect(sentimentTone(-0.6)).toBe('negative');
    expect(sentimentTone(0)).toBe('neutral');
    expect(sentimentTone(0.6)).toBe('positive');
    expect(sentimentTone(null)).toBe('neutral');
  });

  it('colours the urgent handoffs red', () => {
    expect(priorityColor('urgent')).toBe('red');
  });
});

describe('slaMinutesLeft', () => {
  const now = new Date('2027-01-18T10:00:00Z');

  it('counts the minutes to the target, negative once it has passed', () => {
    expect(slaMinutesLeft('2027-01-18T10:30:00Z', now)).toBe(30);
    expect(slaMinutesLeft('2027-01-18T09:45:00Z', now)).toBe(-15);
    expect(slaMinutesLeft(null, now)).toBeNull();
  });
});
