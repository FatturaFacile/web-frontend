import { describe, expect, it } from 'vitest';
import { IshikawaContent, NCR_TRANSITIONS } from '@core';
import {
  emptyContent,
  emptyEightD,
  emptyIshikawa,
  fishboneBones,
  formatBytes,
  ishikawaCauseCount,
  nextStatuses,
  stepIndex,
} from './ncr.util';

describe('ncr.util', () => {
  it('places a status on the workflow stepper', () => {
    expect(stepIndex('open')).toBe(0);
    expect(stepIndex('investigating')).toBe(0);
    expect(stepIndex('rca_in_progress')).toBe(2);
    expect(stepIndex('verification')).toBe(4);
    expect(stepIndex('closed')).toBe(5);
    expect(stepIndex('cancelled')).toBe(0);
  });

  it('offers the workflow moves of an open status and none for a final one', () => {
    expect(nextStatuses('open')).toEqual(NCR_TRANSITIONS['open']);
    expect(nextStatuses('capa_in_progress')).toContain('verification');
    expect(nextStatuses('closed')).toEqual([]);
    expect(nextStatuses('cancelled')).toEqual([]);
  });

  it('builds an empty document for each method', () => {
    expect(emptyContent('five_whys')).toEqual({ whys: [{ question: null, answer: '' }] });
    expect(Object.keys((emptyContent('ishikawa') as IshikawaContent).categories)).toEqual([
      'man',
      'machine',
      'method',
      'material',
      'measurement',
      'environment',
    ]);
    expect(Object.keys(emptyEightD())).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8']);
    expect(Object.keys(emptyEightD().d2)).toEqual([
      'who',
      'what',
      'where',
      'when',
      'why',
      'how',
      'how_many',
    ]);
  });

  it('counts the causes and sub causes of a fishbone', () => {
    const content = emptyIshikawa();
    content.categories.man = [{ text: 'Untrained', sub_causes: ['No onboarding', 'No checklist'] }];
    content.categories.machine = [{ text: 'Worn tool', sub_causes: [] }];

    expect(ishikawaCauseCount(content)).toBe(4);
  });

  it('lays the six categories on both sides of the spine', () => {
    const content = emptyIshikawa();
    content.categories.method = [{ text: 'No SOP', sub_causes: [] }];
    const bones = fishboneBones(content, 900);

    expect(bones).toHaveLength(6);
    expect(bones.filter((bone) => bone.top)).toHaveLength(3);
    expect(bones.find((bone) => bone.category === 'method')?.labels).toEqual(['No SOP']);
    const xs = bones.slice(0, 3).map((bone) => bone.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });

  it('formats file sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
