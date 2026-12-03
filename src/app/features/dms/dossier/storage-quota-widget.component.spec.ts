import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { DmsApiService, DmsStorageUsage } from '@core';
import { StorageQuotaWidgetComponent } from './storage-quota-widget.component';

function usage(overrides: Partial<DmsStorageUsage> = {}): DmsStorageUsage {
  return {
    quota_bytes: 1000,
    physical_bytes: 250,
    logical_bytes: 400,
    saved_bytes: 150,
    available_bytes: 750,
    used_ratio: 0.25,
    is_near_limit: false,
    is_full: false,
    blob_count: 2,
    version_count: 3,
    ...overrides,
  };
}

function render(response: unknown) {
  const api = { getStorageUsage: vi.fn(() => response) };
  TestBed.configureTestingModule({ providers: [{ provide: DmsApiService, useValue: api }] });
  const fixture = TestBed.createComponent(StorageQuotaWidgetComponent);
  fixture.detectChanges();
  return { fixture, api, root: fixture.nativeElement as HTMLElement };
}

describe('StorageQuotaWidgetComponent', () => {
  it('shows the space used against the quota', () => {
    const { root, api } = render(of({ success: true, message: '', data: usage() }));

    expect(api.getStorageUsage).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-test="storage-quota"]')).not.toBeNull();
    expect(root.querySelector('nz-progress')).not.toBeNull();
  });

  it('tells what deduplication saved', () => {
    const { root } = render(of({ success: true, message: '', data: usage() }));

    expect(root.querySelector('[data-test="storage-saved"]')).not.toBeNull();
  });

  it('does not talk about savings when there are none', () => {
    const { root } = render(of({ success: true, message: '', data: usage({ saved_bytes: 0 }) }));

    expect(root.querySelector('[data-test="storage-saved"]')).toBeNull();
  });

  it('warns when the vault is almost full and when it is full', () => {
    const near = render(of({ success: true, message: '', data: usage({ is_near_limit: true, physical_bytes: 950 }) }));
    expect(near.root.textContent).toContain('dmsDossier.storage.nearLimit');
    TestBed.resetTestingModule();

    const full = render(of({ success: true, message: '', data: usage({ is_full: true, is_near_limit: true, physical_bytes: 1000 }) }));
    expect(full.root.textContent).toContain('dmsDossier.storage.full');
    expect(full.root.textContent).not.toContain('dmsDossier.storage.nearLimit');
  });

  it('shows no bar for an unlimited quota', () => {
    const { root } = render(of({ success: true, message: '', data: usage({ quota_bytes: null, available_bytes: null, used_ratio: null }) }));

    expect(root.querySelector('nz-progress')).toBeNull();
    expect(root.textContent).toContain('dmsDossier.storage.usedUnlimited');
  });

  it('shows nothing when the usage cannot be read and reads it again on refresh', () => {
    const { fixture, api, root } = render(throwError(() => new Error('offline')));

    expect(root.querySelector('[data-test="storage-quota"]')).toBeNull();

    api.getStorageUsage.mockReturnValue(of({ success: true, message: '', data: usage() }));
    fixture.componentInstance.refresh();
    fixture.detectChanges();

    expect(api.getStorageUsage).toHaveBeenCalledTimes(2);
    expect(root.querySelector('[data-test="storage-quota"]')).not.toBeNull();
  });
});
