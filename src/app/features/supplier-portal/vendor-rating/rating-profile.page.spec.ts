import { TestBed } from '@angular/core/testing';
import { VendorRatingApiService } from '@data-access/supplier-portal/vendor-rating-api.service';
import { DEFAULT_RATING_PROFILE, RatingProfile } from '@domain/supplier-portal/vendor-rating.models';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, problemError, screenProviders, settle } from '../../../../testing/supplier-portal';
import { RatingProfilePageComponent } from './rating-profile.page';

const profile: RatingProfile = { ...DEFAULT_RATING_PROFILE, id: 'p-1', updatedBy: null, updatedAt: null };

describe('RatingProfilePageComponent', () => {
  const api = { profile: vi.fn(), saveProfile: vi.fn() };
  const message = messageSpy();

  async function render() {
    const fixture = TestBed.createComponent(RatingProfilePageComponent);
    await settle(fixture);
    return fixture;
  }
  const saveButton = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('[data-testid="save-profile"]');

  beforeEach(() => {
    vi.clearAllMocks();
    api.profile.mockReturnValue(of(profile));
    api.saveProfile.mockImplementation((values: unknown) => of({ ...profile, ...(values as object) }));
    TestBed.configureTestingModule({ providers: [...screenProviders(message), { provide: VendorRatingApiService, useValue: api }, { provide: NzMessageService, useValue: message }] });
  });

  it('fills the form with the profile of the company and shows a total of 100', async () => {
    const fixture = await render();

    expect(fixture.componentInstance.form.getRawValue().weights.delivery).toBe(40);
    expect(fixture.componentInstance.total()).toBe(100);
    expect(fixture.componentInstance.issues()).toEqual([]);
    expect(saveButton(fixture.nativeElement)?.disabled).toBe(false);
  });

  it('blocks the save while the weights do not add up to 100 and names the problem', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.form.controls.weights.patchValue({ delivery: 50 });
    await settle(fixture);

    expect(component.total()).toBe(110);
    expect(component.issues()).toContain('WEIGHTS_SUM');
    expect(saveButton(fixture.nativeElement)?.disabled).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="issues"]')?.textContent).toContain('VENDOR_RATING.VALIDATION.WEIGHTS_SUM');
    component.save();
    expect(api.saveProfile).not.toHaveBeenCalled();
  });

  it('rejects thresholds out of order and a window out of range', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component.form.controls.thresholds.patchValue({ a: 60, b: 70 });
    component.form.controls.windowMonths.setValue(0);

    expect(component.issues()).toEqual(expect.arrayContaining(['THRESHOLDS_ORDER', 'WINDOW_RANGE']));
  });

  it('treats an emptied field as invalid instead of zero', async () => {
    const fixture = await render();

    fixture.componentInstance.form.controls.weights.patchValue({ price: null });

    expect(fixture.componentInstance.issues().length).toBeGreaterThan(0);
  });

  it('saves a valid profile and tells the user', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;
    component.form.controls.weights.patchValue({ delivery: 30, quality: 40 });
    component.form.controls.windowMonths.setValue(24);

    component.save();

    expect(api.saveProfile).toHaveBeenCalledWith({
      weights: { delivery: 30, quality: 40, price: 15, compliance: 15 },
      thresholds: { a: 85, b: 70, c: 50 },
      windowMonths: 24,
    });
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('restores the defaults', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;
    component.form.controls.weights.patchValue({ delivery: 10 });

    component.resetDefaults();

    expect(component.form.getRawValue().weights.delivery).toBe(40);
  });

  it('shows a read-only warning, not the raw error, when the user may not read the profile', async () => {
    api.profile.mockReturnValue(throwError(() => problemError(403, { detail: 'Forbidden' })));
    const fixture = await render();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="read-only"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="problem-alert"]')).toBeNull();
  });
});
