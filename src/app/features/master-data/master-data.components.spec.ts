import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, MasterDataApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { MdmDeduplicationCenterComponent } from './mdm-deduplication-center.component';
import { MdmDuplicateAlertComponent } from './mdm-duplicate-alert.component';
import { MdmDuplicateWarningModalComponent } from './mdm-duplicate-warning-modal.component';
import { MdmMatchListComponent } from './mdm-match-list.component';
import { MdmMergeWizardComponent } from './mdm-merge-wizard.component';
import { MdmRegistrySearchComponent } from './mdm-registry-search.component';
import { audit, candidate, match, pageOf, previewPartner, registryResult, translateSpy } from './master-data.testing';

describe('master data screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      lookupRegistry: vi.fn(() =>
        of({ results: [registryResult()], meta: { query_type: 'vat', normalized_term: 'IT00743110157', from_cache: false, warnings: [] } }),
      ),
      listCandidates: vi.fn(() => of(pageOf([candidate('c-1'), candidate('c-2', { other_partner_id: null, other_partner: null })]))),
      resolveCandidate: vi.fn((id: string) => of(candidate(id, { resolution_action: 'Discard' }))),
      startBatch: vi.fn(() => of({ enrich: true, scan_duplicates: true })),
      listMergeAudits: vi.fn(() => of(pageOf([audit('a-1')]))),
      mergePreview: vi.fn(() =>
        of([previewPartner('p-1', { email: null }, { invoices: 4 }), previewPartner('p-2', { email: 'a@rossi.it' }, { invoices: 2 })]),
      ),
      merge: vi.fn(() => of([audit('a-9')])),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        { provide: MasterDataApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
        { provide: I18nService, useValue: translateSpy() },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  describe('match list and alerts', () => {
    it('shows the score and every explicit reason of a match and emits the quick actions', () => {
      const fixture = TestBed.createComponent(MdmMatchListComponent);
      fixture.componentRef.setInput('matches', [match('p-7', 95)]);
      const opened = vi.fn();
      const viewed = vi.fn();
      fixture.componentInstance.openMerge.subscribe(opened);
      fixture.componentInstance.viewPartner.subscribe(viewed);
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;

      expect(el.querySelectorAll('[data-test="reason"]')).toHaveLength(2);
      expect(el.querySelector('[data-test="score"]')?.textContent).toContain('MDM.UI.duplicates.score');
      (el.querySelector('[data-test="open-merge"]') as HTMLButtonElement).click();
      (el.querySelector('[data-test="view-partner"]') as HTMLButtonElement).click();
      expect(opened).toHaveBeenCalledWith(expect.objectContaining({ partner: expect.objectContaining({ id: 'p-7' }) }));
      expect(viewed).toHaveBeenCalledTimes(1);
    });

    it('shows the inline alert only while there are matches, and the failure notice when the check failed', () => {
      const fixture = TestBed.createComponent(MdmDuplicateAlertComponent);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-test="duplicate-alert"]')).toBeNull();

      fixture.componentRef.setInput('failed', true);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-test="duplicate-check-failed"]')).not.toBeNull();

      fixture.componentRef.setInput('matches', [match('p-1'), match('p-2', 70)]);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-test="duplicate-alert"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('[data-test="duplicate-check-failed"]')).toBeNull();
    });

    it('lets the user ignore the pre-save warning or go back', () => {
      const fixture = TestBed.createComponent(MdmDuplicateWarningModalComponent);
      fixture.componentRef.setInput('open', true);
      fixture.componentRef.setInput('matches', [match('p-1')]);
      const ignored = vi.fn();
      const cancelled = vi.fn();
      fixture.componentInstance.ignored.subscribe(ignored);
      fixture.componentInstance.cancelled.subscribe(cancelled);
      fixture.detectChanges();

      (document.querySelector('[data-test="ignore"]') as HTMLButtonElement).click();
      (document.querySelector('[data-test="cancel"]') as HTMLButtonElement).click();

      expect(ignored).toHaveBeenCalledTimes(1);
      expect(cancelled).toHaveBeenCalledTimes(1);
    });
  });

  describe('registry search', () => {
    it('searches after the debounce, shows the certified card and emits the chosen result', async () => {
      vi.useFakeTimers();
      const fixture = TestBed.createComponent(MdmRegistrySearchComponent);
      const chosen = vi.fn();
      fixture.componentInstance.resultSelected.subscribe(chosen);
      fixture.detectChanges();

      fixture.componentInstance.onTerm('IT00743110157');
      await vi.advanceTimersByTimeAsync(400);
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;

      expect(api['lookupRegistry']).toHaveBeenCalledWith({ q: 'IT00743110157', scope: 'auto', limit: 10 });
      expect(el.querySelectorAll('[data-test="registry-result"]')).toHaveLength(1);
      expect(el.querySelector('[data-test="identifier"]')?.textContent).toContain('IT00743110157');
      expect(el.querySelector('[data-test="vat-status"]')?.textContent).toContain('MDM.UI.vatStatus.Active');
      (el.querySelector('[data-test="use-result"]') as HTMLButtonElement).click();
      expect(chosen).toHaveBeenCalledWith(expect.objectContaining({ legal_name: 'ROSSI COSTRUZIONI S.R.L.' }));
    });

    it('does not call the registries below three characters', async () => {
      vi.useFakeTimers();
      const fixture = TestBed.createComponent(MdmRegistrySearchComponent);
      fixture.detectChanges();

      fixture.componentInstance.onTerm('ab');
      await vi.advanceTimersByTimeAsync(400);
      fixture.detectChanges();

      expect(api['lookupRegistry']).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('[data-test="registry-min-chars"]')).not.toBeNull();
    });

    it('shows the registries that did not answer and the empty and failed states', async () => {
      vi.useFakeTimers();
      api['lookupRegistry'].mockReturnValueOnce(
        of({ results: [], meta: { query_type: 'company_name', normalized_term: 'x', from_cache: false, warnings: [{ registry: 'ch', reason: 'circuit_open' }] } }),
      );
      const fixture = TestBed.createComponent(MdmRegistrySearchComponent);
      fixture.detectChanges();

      fixture.componentInstance.onTerm('Alpina');
      await vi.advanceTimersByTimeAsync(400);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-test="registry-warning"]')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('[data-test="registry-empty"]')).not.toBeNull();

      api['lookupRegistry'].mockReturnValueOnce(throwError(() => new Error('down')));
      fixture.componentInstance.onScope('ch');
      await vi.advanceTimersByTimeAsync(400);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-test="registry-error"]')).not.toBeNull();
    });
  });

  describe('merge wizard', () => {
    function openWizard() {
      const fixture = TestBed.createComponent(MdmMergeWizardComponent);
      fixture.componentRef.setInput('partnerIds', ['p-1', 'p-2']);
      fixture.componentRef.setInput('open', true);
      const merged = vi.fn();
      fixture.componentInstance.merged.subscribe(merged);
      fixture.detectChanges();
      return { fixture, merged };
    }

    it('loads the partners with the documents that will move', async () => {
      const { fixture } = openWizard();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['mergePreview']).toHaveBeenCalledWith(['p-1', 'p-2']);
      expect(document.querySelectorAll('[data-test="partner-card"]')).toHaveLength(2);
      expect(document.querySelector('[data-test="count-invoices"]')?.textContent).toContain('4');
    });

    it('walks the three steps and executes the merge only after the acknowledgement', async () => {
      const { fixture, merged } = openWizard();
      await fixture.whenStable();
      fixture.detectChanges();
      const click = (test: string) => (document.querySelector(`[data-test="${test}"]`) as HTMLButtonElement).click();

      click('next');
      fixture.detectChanges();
      expect(document.querySelectorAll('[data-test="matrix-row"]').length).toBeGreaterThan(0);
      click('take-all-right');
      click('next');
      fixture.detectChanges();

      expect((document.querySelector('[data-test="execute"]') as HTMLButtonElement).disabled).toBe(true);
      (document.querySelector('[data-test="acknowledge"]') as HTMLInputElement).click();
      fixture.detectChanges();
      click('execute');
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['merge']).toHaveBeenCalledWith({
        survivor_partner_id: 'p-1',
        absorbed_partner_ids: ['p-2'],
        field_resolutions: { company_name: 'p-2' },
      });
      expect(merged).toHaveBeenCalledTimes(1);
      expect(document.querySelector('[data-test="wizard-result"]')).not.toBeNull();
    });
  });

  describe('deduplication center', () => {
    it('lists the pending candidates and offers a merge only where there are two stored partners', async () => {
      const fixture = TestBed.createComponent(MdmDeduplicationCenterComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;

      expect(api['listCandidates']).toHaveBeenCalledWith(expect.objectContaining({ resolution_action: 'Pending' }));
      expect(el.querySelectorAll('[data-test="candidate-row"]')).toHaveLength(2);
      expect(el.querySelectorAll('[data-test="merge"]')).toHaveLength(1);
    });

    it('records Discard and keeps the list consistent', async () => {
      const fixture = TestBed.createComponent(MdmDeduplicationCenterComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      (fixture.nativeElement.querySelector('[data-test="discard"]') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['resolveCandidate']).toHaveBeenCalledWith('c-1', { action: 'Discard' });
      expect(fixture.nativeElement.querySelectorAll('[data-test="candidate-row"]')).toHaveLength(1);
    });
  });
});
