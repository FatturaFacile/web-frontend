import { describe, expect, it } from 'vitest';
import { UniMobility } from '@core';
import {
  newMobilityDraft,
  payloadOfMobility,
  torOf,
  torRowsOf,
} from './university-mobility.component';
import {
  graduatePayloadOf,
  newGraduateDraft,
  thesisActions,
  thesisPayloadOf,
} from './university-graduation.component';

function validDraft() {
  const draft = newMobilityDraft(new Date(2026, 9, 1));
  draft.host_institution_name = ' Universität Wien ';
  draft.host_country = 'at';
  draft.start_date = '2026-10-01';
  draft.end_date = '2027-02-28';
  draft.courses = [
    { code: 'W1', name: 'Algebra', ects: 6, home_course_id: 'c1' },
    { code: 'W2', name: 'Logic', ects: 4, home_course_id: 'c2' },
  ];
  return draft;
}

describe('mobility learning agreement', () => {
  it('starts with the current academic year', () => {
    expect(newMobilityDraft(new Date(2026, 9, 1)).academic_year).toBe('2026/2027');
  });

  it('builds the payload with host courses and mappings', () => {
    const payload = payloadOfMobility(validDraft());
    expect(payload?.host_country).toBe('AT');
    expect(payload?.host_institution_name).toBe('Universität Wien');
    expect(payload?.ola.host_courses).toEqual([
      { code: 'W1', name: 'Algebra', ects: 6 },
      { code: 'W2', name: 'Logic', ects: 4 },
    ]);
    expect(payload?.ola.mappings).toEqual([
      { host_code: 'W1', home_course_id: 'c1' },
      { host_code: 'W2', home_course_id: 'c2' },
    ]);
  });

  it('rejects incomplete agreements', () => {
    const noMapping = validDraft();
    noMapping.courses[1].home_course_id = null;
    expect(payloadOfMobility(noMapping)).toBeNull();

    const duplicated = validDraft();
    duplicated.courses[1].code = 'W1';
    expect(payloadOfMobility(duplicated)).toBeNull();

    const badCountry = validDraft();
    badCountry.host_country = 'AUT';
    expect(payloadOfMobility(badCountry)).toBeNull();

    const reversed = validDraft();
    reversed.end_date = '2026-01-01';
    expect(payloadOfMobility(reversed)).toBeNull();
  });

  it('requires an ECTS grade for every row of the transcript of records', () => {
    const agreement = {
      ola_learning_agreement_json: { host_courses: [{ code: 'W1', name: 'Algebra', ects: 6 }] },
    } as unknown as UniMobility;
    const rows = torRowsOf(agreement);
    expect(rows).toEqual([{ host_code: 'W1', ects: 6, ects_grade: null }]);
    expect(torOf(rows, { W1: 'Algebra' })).toBeNull();
    expect(torOf([{ host_code: 'W1', ects: 6, ects_grade: 'B' }], { W1: 'Algebra' })).toEqual({
      courses: [{ host_code: 'W1', name: 'Algebra', ects: 6, ects_grade: 'B' }],
    });
    expect(torOf([], {})).toBeNull();
  });
});

describe('thesis and graduation', () => {
  it('requires a thesis title', () => {
    expect(thesisPayloadOf({ thesis_title: ' ', co_supervisor_name: '' })).toBeNull();
    expect(thesisPayloadOf({ thesis_title: ' On rings ', co_supervisor_name: ' ' })).toEqual({
      thesis_title: 'On rings',
      co_supervisor_name: null,
    });
  });

  it('opens the actions of each stage of the thesis flow', () => {
    expect(
      thesisActions({ status: 'requested', plagiarism_similarity_score: null, has_pdfa: false }),
    ).toEqual(['approve']);
    expect(
      thesisActions({
        status: 'supervisor_approved',
        plagiarism_similarity_score: null,
        has_pdfa: false,
      }),
    ).toEqual(['plagiarism']);
    expect(
      thesisActions({
        status: 'supervisor_approved',
        plagiarism_similarity_score: 12,
        has_pdfa: false,
      }),
    ).toEqual(['plagiarism', 'deposit']);
    expect(
      thesisActions({
        status: 'supervisor_approved',
        plagiarism_similarity_score: 40,
        has_pdfa: false,
      }),
    ).toEqual(['plagiarism']);
    expect(
      thesisActions({ status: 'deposited', plagiarism_similarity_score: 12, has_pdfa: true }),
    ).toEqual(['plagiarism', 'schedule']);
    expect(
      thesisActions({ status: 'scheduled', plagiarism_similarity_score: 12, has_pdfa: true }),
    ).toEqual(['graduate']);
    expect(
      thesisActions({ status: 'graduated', plagiarism_similarity_score: 12, has_pdfa: true }),
    ).toEqual([]);
  });

  it('builds the graduation payload', () => {
    expect(graduatePayloadOf(newGraduateDraft())).toBeNull();
    const draft = newGraduateDraft('2027-03-20');
    expect(graduatePayloadOf(draft)).toEqual({
      graduation_date: '2027-03-20',
      commission_bonus_points: 0,
      commission_laude: false,
      primary_language: 'it',
      virtual_stamp_duty_auth: null,
      thesis_grade: null,
    });
    expect(graduatePayloadOf({ ...draft, commission_bonus_points: -1 })).toBeNull();
  });
});
