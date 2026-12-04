import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CiGapRow, CorporateInsuranceApiService, I18nService } from '@core';
import { icons } from '../../icons-provider';
import { UncoveredAssetsStore } from './uncovered-assets.store';
import { UncoveredAssetsDrawerComponent } from './uncovered-assets-drawer.component';

function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });

const row = (id: string, type: CiGapRow['asset_type'], policies: string[]): CiGapRow => ({
  asset_type: type,
  asset_id: id,
  asset_label: `asset ${id}`,
  suggested_value: '12000.00',
  currency: 'CHF',
  acquired_on: '2028-02-20',
  newly_acquired: id === 'a',
  required_categories: ['PROPERTY_ALL_RISKS'],
  suggested_policies: policies.map((policy) => ({
    id: policy,
    policy_number: `POL-${policy}`,
    category: 'PROPERTY_ALL_RISKS',
    insurer_name: 'Insurer',
  })),
});

interface DrawerShape {
  store: InstanceType<typeof UncoveredAssetsStore>;
  assign: () => Promise<void>;
  canAssign: () => boolean;
  target: () => string | null;
}

describe('UncoveredAssetsDrawerComponent', () => {
  let fixture: ComponentFixture<UncoveredAssetsDrawerComponent>;
  let api: { getUncoveredAssets: ReturnType<typeof vi.fn>; attachAssets: ReturnType<typeof vi.fn> };

  const shape = () => fixture.componentInstance as unknown as DrawerShape;

  async function open(policyId: string | null): Promise<void> {
    fixture = TestBed.createComponent(UncoveredAssetsDrawerComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('policyId', policyId);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      getUncoveredAssets: vi
        .fn()
        .mockReturnValue(
          wrap([row('a', 'fixed_asset', ['p1', 'p2']), row('b', 'vehicle', ['p2'])]),
        ),
      attachAssets: vi.fn().mockReturnValue(wrap([])),
    };

    TestBed.configureTestingModule({
      imports: [UncoveredAssetsDrawerComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: CorporateInsuranceApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
  });

  it('loads the uncovered assets when it opens', async () => {
    await open('p1');

    expect(api.getUncoveredAssets).toHaveBeenCalledWith(false);
    expect(shape().store.rows()).toHaveLength(2);
  });

  it('cannot assign before a row is selected', async () => {
    await open('p1');

    expect(shape().canAssign()).toBe(false);
    await shape().assign();
    expect(api.attachAssets).not.toHaveBeenCalled();
  });

  it('assigns the selected rows to the policy of the page with the suggested values', async () => {
    await open('p1');
    shape().store.toggle(shape().store.rows()[0], true);

    expect(shape().canAssign()).toBe(true);
    await shape().assign();

    expect(api.attachAssets).toHaveBeenCalledWith('p1', {
      assets: [{ asset_type: 'fixed_asset', asset_id: 'a', declared_value: 12000 }],
    });
  });

  it('lets the user assign to the only policy that suits every selected row when the drawer has no policy', async () => {
    await open(null);
    shape().store.toggleAll(true);
    fixture.detectChanges();

    expect(shape().target()).toBe('p2');
    await shape().assign();

    expect(api.attachAssets).toHaveBeenCalledWith(
      'p2',
      expect.objectContaining({ assets: expect.any(Array) }),
    );
    expect((api.attachAssets.mock.calls[0][1] as { assets: unknown[] }).assets).toHaveLength(2);
  });

  it('has no target when the selected rows share no policy', async () => {
    api.getUncoveredAssets.mockReturnValue(
      wrap([row('a', 'fixed_asset', ['p1']), row('b', 'vehicle', ['p2'])]),
    );
    await open(null);
    shape().store.toggleAll(true);
    fixture.detectChanges();

    expect(shape().target()).toBeNull();
    expect(shape().canAssign()).toBe(false);
  });
});
