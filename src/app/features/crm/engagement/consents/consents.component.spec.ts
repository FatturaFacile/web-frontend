import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CrmApiService, I18nService, PermissionsService } from '@core';
import { icons } from '../../../../icons-provider';
import { ConsentsComponent } from './consents.component';

const page = (data: unknown[]) => ({
  success: true,
  message: '',
  data,
  meta: { current_page: 1, from: null, last_page: 1, per_page: 15, to: null, total: data.length },
});

describe('ConsentsComponent', () => {
  const api = {
    getContacts: vi.fn(),
    getLeads: vi.fn(),
    getConsents: vi.fn(),
    storeConsent: vi.fn(),
    getContactMerges: vi.fn(),
    mergeContacts: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    api.getContacts.mockReturnValue(of(page([{ id: 'c1', company_name: 'Acme', email: 'a@acme.ch' }])));
    api.getLeads.mockReturnValue(of(page([{ id: 'l1', first_name: 'Anna', last_name: 'Neri' }])));
    api.getConsents.mockReturnValue(of({ effective: [], history: [] }));
    api.storeConsent.mockReturnValue(of({}));
    api.getContactMerges.mockReturnValue(of(page([])));
    api.mergeContacts.mockReturnValue(of({}));

    await TestBed.configureTestingModule({
      imports: [ConsentsComponent],
      providers: [
        provideNzIcons(icons),
        { provide: CrmApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
        { provide: I18nService, useValue: { translate: vi.fn((key: string) => key), currentLanguage: signal('it') } },
        { provide: NzMessageService, useValue: { success: vi.fn() } },
      ],
    }).compileComponents();
  });

  it('reads and records the consents of the chosen lead', () => {
    const fixture = TestBed.createComponent(ConsentsComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component['changeKind']('lead');
    component['selectSubject']('l1');
    expect(api.getConsents).toHaveBeenCalledWith({ lead_id: 'l1' });

    component['record']();
    expect(api.storeConsent).toHaveBeenCalledWith({
      lead_id: 'l1',
      channel: 'email',
      purpose: 'marketing',
      status: 'granted',
      source: 'in_person',
      evidence: null,
    });
  });

  it('merges two different contacts only', () => {
    const fixture = TestBed.createComponent(ConsentsComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component['openMerge']();
    component['survivorId'] = 'c1';
    component['mergedId'] = 'c1';
    component['merge']();
    expect(api.mergeContacts).not.toHaveBeenCalled();

    component['mergedId'] = 'c2';
    component['merge']();
    expect(api.mergeContacts).toHaveBeenCalledWith({ survivor_id: 'c1', merged_id: 'c2', fill_missing: true });
  });
});
