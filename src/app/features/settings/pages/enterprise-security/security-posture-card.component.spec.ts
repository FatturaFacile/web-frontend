import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EnterpriseAuthApiService, PostureSetting, SecurityPosture } from '@core';
import { icons } from '../../../../icons-provider';
import { categoryStatus, scoreStatus, SecurityPostureCardComponent } from './security-posture-card.component';

const posture: SecurityPosture = {
  score: 62,
  grade: 'C',
  categories: [
    { key: 'password_strength', translation_key: 'security.posture.category.password_strength', score: 15, max: 15, status: 'pass' },
    { key: 'mfa_enforcement', translation_key: 'security.posture.category.mfa_enforcement', score: 15, max: 25, status: 'partial' },
    { key: 'conditional_access', translation_key: 'security.posture.category.conditional_access', score: 0, max: 10, status: 'fail' },
  ],
  recommendations: [
    { key: 'mfa_enforcement', translation_key: 'security.posture.recommendation.mfa_enforcement', severity: 'medium', points: 10, setting: 'two_factor.require_for' },
    { key: 'conditional_access', translation_key: 'security.posture.recommendation.conditional_access', severity: 'low', points: 10, setting: 'conditional_access' },
  ],
  mfa_adoption: { enrolled: 3, total: 4, percent: 75, passkey_users: 1 },
};

describe('score helpers', () => {
  it('maps the score to a progress status', () => {
    expect(scoreStatus(90)).toBe('success');
    expect(scoreStatus(75)).toBe('success');
    expect(scoreStatus(60)).toBe('normal');
    expect(scoreStatus(20)).toBe('exception');
  });

  it('maps the category status to a progress status', () => {
    expect(categoryStatus('pass')).toBe('success');
    expect(categoryStatus('partial')).toBe('normal');
    expect(categoryStatus('fail')).toBe('exception');
  });
});

describe('SecurityPostureCardComponent', () => {
  const api = { getPosture: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [provideNzIcons(icons), { provide: EnterpriseAuthApiService, useValue: api }],
    });
  });

  function create() {
    const fixture = TestBed.createComponent(SecurityPostureCardComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows the gauge, the grade, the adoption and one row per category', () => {
    api.getPosture.mockReturnValue(of({ success: true, message: '', data: posture }));
    const { el } = create();

    expect(el.querySelector('[data-testid="posture-gauge"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="posture-grade"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="posture-adoption"]')).not.toBeNull();
    expect(el.querySelectorAll('[data-testid^="posture-category-"]')).toHaveLength(3);
    expect(el.querySelectorAll('[data-testid^="posture-recommendation-"]')).toHaveLength(2);
  });

  it('shows the empty state when nothing is left to improve', () => {
    api.getPosture.mockReturnValue(of({ success: true, message: '', data: { ...posture, score: 100, grade: 'A', recommendations: [] } }));
    const { el } = create();

    expect(el.querySelector('[data-testid="posture-none"]')).not.toBeNull();
  });

  it('asks the page to jump to the setting of the chosen recommendation', () => {
    api.getPosture.mockReturnValue(of({ success: true, message: '', data: posture }));
    const { fixture, el } = create();
    const chosen: PostureSetting[] = [];
    fixture.componentInstance.settingSelected.subscribe((setting) => chosen.push(setting));

    (el.querySelector('[data-testid="posture-recommendation-conditional_access"]') as HTMLButtonElement).click();

    expect(chosen).toEqual(['conditional_access']);
  });

  it('reports a failed load and reloads on demand', () => {
    api.getPosture.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500, error: { detail: 'No score today' } })));
    const { fixture, el } = create();

    expect(el.querySelector('[data-testid="posture-error"]')).not.toBeNull();

    api.getPosture.mockReturnValue(of({ success: true, message: '', data: posture }));
    (el.querySelector('[data-testid="posture-refresh"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(api.getPosture).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[data-testid="posture-error"]')).toBeNull();
  });
});
