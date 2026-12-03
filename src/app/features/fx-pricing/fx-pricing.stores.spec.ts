import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FxPricingApiService, InventoryApiService } from '@core';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  blockedDocument,
  breachedList,
  corridorRule,
  dictionary,
  item,
  marginDocument,
  paged,
  priceList,
  profile,
  proposal,
  repricePreview,
  roundingPreview,
  wrap,
} from './fx-pricing.testing';
import {
  FxPricingDetailStore,
  FxPricingGuardStore,
  FxPricingListsStore,
  FxPricingLookupStore,
  FxPricingProfilesStore,
  FxPricingRepricingStore,
  FxPricingSpotStore,
  FxPricingTesterStore,
} from './fx-pricing.stores';

const problem = (code: string, detail: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail } }));

const METHODS = [
  'getDictionary',
  'getSpotRate',
  'listRoundingProfiles',
  'saveRoundingProfile',
  'deleteRoundingProfile',
  'previewRounding',
  'listPriceLists',
  'getPriceList',
  'savePriceList',
  'deletePriceList',
  'getClausePreview',
  'listItems',
  'addItem',
  'generateItems',
  'updateItem',
  'resetOverride',
  'deleteItem',
  'saveCorridor',
  'evaluateCorridor',
  'listProposals',
  'dismissProposal',
  'previewReprice',
  'applyReprice',
  'evaluateDocument',
  'unlockDocument',
];

describe('fx pricing stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let inventory: { getPriceLists: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = Object.fromEntries(METHODS.map((name) => [name, vi.fn()]));
    inventory = { getPriceLists: vi.fn() };

    TestBed.configureTestingModule({
      // The stores are provided by the component that owns them, so the spec provides them too.
      providers: [
        { provide: FxPricingApiService, useValue: api },
        { provide: InventoryApiService, useValue: inventory },
        FxPricingDetailStore,
        FxPricingGuardStore,
        FxPricingListsStore,
        FxPricingProfilesStore,
        FxPricingRepricingStore,
        FxPricingSpotStore,
        FxPricingTesterStore,
      ],
    });
  });

  describe('FxPricingLookupStore', () => {
    it('loads the dictionary once and exposes enumerations, defaults and permissions', async () => {
      api['getDictionary'].mockReturnValue(
        wrap(
          dictionary({ permissions: { approve_margin_override: true }, company_currency: 'CHF' }),
        ),
      );
      const store = TestBed.inject(FxPricingLookupStore);

      await store.load();
      await store.load();

      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      expect(store.loaded()).toBe(true);
      expect(store.canApproveOverride()).toBe(true);
      expect(store.overrideMinLength()).toBe(10);
      expect(store.companyCurrency()).toBe('CHF');
      expect(store.enums()?.currencies).toEqual(['CHF', 'EUR', 'USD', 'GBP']);
      expect(store.defaults()?.clause_template_key).toBe('PDF.QUOTE.FX_CLAUSE.STANDARD');

      await store.load(true);
      expect(api['getDictionary']).toHaveBeenCalledTimes(2);
    });

    it('stays unloaded and without permissions when the dictionary cannot be read', async () => {
      api['getDictionary'].mockReturnValue(problem('forbidden', 'No access', 403));
      const store = TestBed.inject(FxPricingLookupStore);

      await store.load();

      expect(store.loaded()).toBe(false);
      expect(store.canApproveOverride()).toBe(false);
      expect(store.overrideMinLength()).toBe(0);
    });

    it('loads the active rounding profiles and the base price lists of the catalog', async () => {
      api['listRoundingProfiles'].mockReturnValue(paged([profile()]));
      inventory.getPriceLists.mockReturnValue(
        of({
          success: true,
          message: 'ok',
          data: [{ id: 'base-1', name: 'Retail EUR', currency: 'EUR' }],
        }),
      );
      const store = TestBed.inject(FxPricingLookupStore);

      await store.loadProfiles();
      await store.loadBasePriceLists();

      expect(api['listRoundingProfiles']).toHaveBeenCalledWith({ active: true, per_page: 100 });
      expect(store.profiles()).toHaveLength(1);
      expect(store.basePriceLists()[0].id).toBe('base-1');
    });
  });

  describe('FxPricingListsStore', () => {
    it('loads a page of lists with the filters and keeps the meta', async () => {
      api['listPriceLists'].mockReturnValue(paged([priceList(), breachedList({ id: 'pl-2' })]));
      const store = TestBed.inject(FxPricingListsStore);

      await store.load({ currency: 'CHF', page: 1 });

      expect(api['listPriceLists']).toHaveBeenCalledWith({ currency: 'CHF', page: 1 });
      expect(store.lists()).toHaveLength(2);
      expect(store.meta()?.total).toBe(2);
      expect(store.withProposal().map((list) => list.id)).toEqual(['pl-2']);
      expect(store.loading()).toBe(false);
    });

    it('keeps the error of a failed load', async () => {
      api['listPriceLists'].mockReturnValue(problem('forbidden', 'No access', 403));
      const store = TestBed.inject(FxPricingListsStore);

      await store.load({});

      expect(store.error()?.message).toBe('No access');
      expect(store.loading()).toBe(false);
    });

    it('saves a list, reads the page again and answers the id of the new list', async () => {
      api['listPriceLists'].mockReturnValue(paged([priceList()]));
      api['savePriceList'].mockReturnValue(wrap(priceList({ id: 'pl-9' })));
      const store = TestBed.inject(FxPricingListsStore);
      await store.load({ active: true });

      const outcome = await store.save({ code: 'X' } as never, null);

      expect(outcome).toMatchObject({ ok: true, id: 'pl-9' });
      expect(api['savePriceList']).toHaveBeenCalledWith({ code: 'X' }, null);
      expect(api['listPriceLists']).toHaveBeenLastCalledWith({ active: true });
    });

    it('answers the refusal of the API as an outcome with its code', async () => {
      api['savePriceList'].mockReturnValue(problem('code_taken', 'Code taken'));
      const store = TestBed.inject(FxPricingListsStore);

      const outcome = await store.save({ code: 'X' } as never, 'pl-1');

      expect(outcome).toMatchObject({ ok: false, code: 'code_taken', id: null });
    });

    it('deletes a list and dismisses a proposal, reading the page again each time', async () => {
      api['listPriceLists'].mockReturnValue(paged([]));
      api['deletePriceList'].mockReturnValue(wrap(null));
      api['dismissProposal'].mockReturnValue(wrap(proposal({ status: 'DISMISSED' })));
      const store = TestBed.inject(FxPricingListsStore);

      expect((await store.remove('pl-1')).ok).toBe(true);
      expect((await store.dismissProposal('pr-1')).ok).toBe(true);

      expect(api['deletePriceList']).toHaveBeenCalledWith('pl-1');
      expect(api['dismissProposal']).toHaveBeenCalledWith('pr-1');
      expect(api['listPriceLists']).toHaveBeenCalledTimes(2);
    });
  });

  describe('FxPricingDetailStore', () => {
    beforeEach(() => {
      api['getPriceList'].mockReturnValue(wrap(breachedList()));
      api['listItems'].mockReturnValue(
        paged([item(), item({ id: 'it-2', is_manual_override: true })]),
      );
      api['listProposals'].mockReturnValue(paged([proposal()]));
    });

    it('loads the list with its items and proposals', async () => {
      const store = TestBed.inject(FxPricingDetailStore);

      await store.load('pl-1');

      expect(store.list()?.id).toBe('pl-1');
      expect(store.items()).toHaveLength(2);
      expect(store.overrideCount()).toBe(1);
      expect(store.proposals()).toHaveLength(1);
      expect(store.corridor()?.current_breach_streak_days).toBe(4);
      expect(store.pendingProposal()?.id).toBe('pr-1');
      expect(api['listProposals']).toHaveBeenCalledWith({ price_list_id: 'pl-1', per_page: 50 });
    });

    it('answers the error of a list that cannot be read', async () => {
      api['getPriceList'].mockReturnValue(problem('price_list_not_found', 'Not found', 404));
      const store = TestBed.inject(FxPricingDetailStore);

      await store.load('missing');

      expect(store.list()).toBeNull();
      expect(store.error()?.code).toBe('price_list_not_found');
    });

    it('edits an item inline and reads the items again with their margin', async () => {
      api['updateItem'].mockReturnValue(wrap(item({ is_manual_override: true })));
      const store = TestBed.inject(FxPricingDetailStore);
      await store.load('pl-1');
      api['listItems'].mockClear();

      const outcome = await store.updateItem('it-1', { unit_price: 49.9 });

      expect(outcome.ok).toBe(true);
      expect(api['updateItem']).toHaveBeenCalledWith('pl-1', 'it-1', { unit_price: 49.9 });
      expect(api['listItems']).toHaveBeenCalledTimes(1);
      expect(store.busy()).toBe(false);
    });

    it('answers the refusal of a price and keeps the screen as it is', async () => {
      api['updateItem'].mockReturnValue(problem('price_invalid', 'Price must be above zero'));
      const store = TestBed.inject(FxPricingDetailStore);
      await store.load('pl-1');

      const outcome = await store.updateItem('it-1', { unit_price: 0 });

      expect(outcome).toMatchObject({ ok: false, code: 'price_invalid' });
      expect(store.items()).toHaveLength(2);
    });

    it('resets an override, deletes and adds an item', async () => {
      api['resetOverride'].mockReturnValue(wrap(item()));
      api['deleteItem'].mockReturnValue(wrap(null));
      api['addItem'].mockReturnValue(wrap(item()));
      const store = TestBed.inject(FxPricingDetailStore);
      await store.load('pl-1');

      expect((await store.resetOverride('it-2')).ok).toBe(true);
      expect((await store.deleteItem('it-2')).ok).toBe(true);
      expect((await store.addItem({ product_id: 'p1', unit_price: 12 })).ok).toBe(true);

      expect(api['resetOverride']).toHaveBeenCalledWith('pl-1', 'it-2');
      expect(api['deleteItem']).toHaveBeenCalledWith('pl-1', 'it-2');
      expect(api['addItem']).toHaveBeenCalledWith('pl-1', { product_id: 'p1', unit_price: 12 });
    });

    it('generates the prices and answers the summary of the run', async () => {
      api['generateItems'].mockReturnValue(
        wrap({ created: 5, updated: 2, skipped_overrides: 1, without_base: 0 }),
      );
      const store = TestBed.inject(FxPricingDetailStore);
      await store.load('pl-1');

      const result = await store.generate({ overwrite_overrides: false });

      expect(result.ok).toBe(true);
      expect(result.summary).toEqual({
        created: 5,
        updated: 2,
        skipped_overrides: 1,
        without_base: 0,
      });
      expect(api['generateItems']).toHaveBeenCalledWith('pl-1', { overwrite_overrides: false });
    });

    it('changes the page and the filters of the items', async () => {
      const store = TestBed.inject(FxPricingDetailStore);
      await store.load('pl-1');

      await store.loadItems({ per_page: 25, search: 'espresso', page: 2 });

      expect(api['listItems']).toHaveBeenLastCalledWith('pl-1', {
        per_page: 25,
        search: 'espresso',
        page: 2,
      });
      expect(store.itemFilters().page).toBe(2);
      expect(store.itemsLoading()).toBe(false);
    });

    it('saves the corridor and evaluates it on demand, keeping the outcome', async () => {
      api['saveCorridor'].mockReturnValue(wrap(corridorRule()));
      api['evaluateCorridor'].mockReturnValue(
        wrap({
          outcome: 'EVALUATED',
          price_list_id: 'pl-1',
          spot_rate: '0.9800',
          spot_rate_date: '2028-03-04',
          reference_fx_rate: '0.940000',
          lower_bound: '0.9165',
          upper_bound: '0.9635',
          deviation_pct: '4.2553',
          breach_streak_days: 4,
          breach_direction: 'ABOVE_UPPER',
          proposal_id: 'pr-1',
        }),
      );
      const store = TestBed.inject(FxPricingDetailStore);
      await store.load('pl-1');

      expect((await store.saveCorridor({} as never)).ok).toBe(true);
      const evaluation = await store.evaluate();

      expect(evaluation.ok).toBe(true);
      expect(evaluation.evaluation?.outcome).toBe('EVALUATED');
      expect(store.lastEvaluation()?.proposal_id).toBe('pr-1');
    });

    it('dismisses a proposal and reads the list and its proposals again', async () => {
      api['dismissProposal'].mockReturnValue(wrap(proposal({ status: 'DISMISSED' })));
      const store = TestBed.inject(FxPricingDetailStore);
      await store.load('pl-1');
      api['getPriceList'].mockClear();
      api['listProposals'].mockClear();

      const outcome = await store.dismissProposal('pr-1');

      expect(outcome.ok).toBe(true);
      expect(api['getPriceList']).toHaveBeenCalledTimes(1);
      expect(api['listProposals']).toHaveBeenCalledTimes(1);
    });

    it('loads the clause in the chosen language and remembers it', async () => {
      api['getClausePreview'].mockReturnValue(
        wrap({
          title: 'Wechselkursanpassungsklausel',
          body: 'Die Preise ...',
          rate_line: '1 EUR = 0.9400 CHF',
          source: 'SNB',
          threshold: '2.50',
          price_list_code: 'CHF-RETAIL',
        }),
      );
      const store = TestBed.inject(FxPricingDetailStore);
      await store.load('pl-1');

      await store.loadClause('de');

      expect(api['getClausePreview']).toHaveBeenCalledWith('pl-1', 'de');
      expect(store.clause()?.title).toBe('Wechselkursanpassungsklausel');
      expect(store.clauseLocale()).toBe('de');
    });

    it('ignores the writes while no list is loaded', async () => {
      const store = TestBed.inject(FxPricingDetailStore);

      expect((await store.resetOverride('it-1')).ok).toBe(true);
      expect(api['resetOverride']).not.toHaveBeenCalled();
    });
  });

  describe('FxPricingProfilesStore', () => {
    it('loads, saves and deletes profiles, reading the page again after each write', async () => {
      api['listRoundingProfiles'].mockReturnValue(paged([profile()]));
      api['saveRoundingProfile'].mockReturnValue(wrap(profile({ id: 'rp-2' })));
      api['deleteRoundingProfile'].mockReturnValue(wrap(null));
      const store = TestBed.inject(FxPricingProfilesStore);

      await store.load({ currency: 'CHF' });
      const saved = await store.save({ code: 'X' } as never, null);
      const removed = await store.remove('rp-2');

      expect(store.profiles()).toHaveLength(1);
      expect(saved).toMatchObject({ ok: true, id: 'rp-2' });
      expect(removed.ok).toBe(true);
      expect(api['listRoundingProfiles']).toHaveBeenCalledTimes(3);
    });

    it('answers the refusal to delete a profile in use', async () => {
      api['deleteRoundingProfile'].mockReturnValue(problem('rounding_profile_in_use', 'In use'));
      const store = TestBed.inject(FxPricingProfilesStore);

      expect(await store.remove('rp-1')).toMatchObject({
        ok: false,
        code: 'rounding_profile_in_use',
      });
    });
  });

  describe('FxPricingTesterStore', () => {
    it('keeps the answer of the live rounding tester', async () => {
      api['previewRounding'].mockReturnValue(wrap(roundingPreview()));
      const store = TestBed.inject(FxPricingTesterStore);

      await store.run({ amount: 47.83, rounding_profile_id: 'rp-1' });

      expect(store.result()?.rounded).toBe('47.85');
      expect(store.loading()).toBe(false);
    });

    it('drops an answer that arrives after a newer request', async () => {
      const slow = new Subject<unknown>();
      api['previewRounding']
        .mockReturnValueOnce(slow)
        .mockReturnValueOnce(wrap(roundingPreview({ rounded: '48.00' })));
      const store = TestBed.inject(FxPricingTesterStore);

      const first = store.run({ amount: 47.83, rounding_profile_id: 'rp-1' });
      await store.run({ amount: 48, rounding_profile_id: 'rp-1' });
      slow.next({ success: true, message: 'ok', data: roundingPreview({ rounded: '47.85' }) });
      slow.complete();
      await first;

      expect(store.result()?.rounded).toBe('48.00');
    });

    it('answers the error of the tester and clears the result', async () => {
      api['previewRounding'].mockReturnValue(problem('rounding_step_required', 'Step required'));
      const store = TestBed.inject(FxPricingTesterStore);

      await store.run({ amount: 10, strategy: 'CUSTOM_STEP' });
      expect(store.error()?.code).toBe('rounding_step_required');
      expect(store.result()).toBeNull();

      store.clear();
      expect(store.error()).toBeNull();
    });
  });

  describe('FxPricingSpotStore', () => {
    it('fetches the latest spot rate of the pair with its source', async () => {
      api['getSpotRate'].mockReturnValue(
        wrap({
          from: 'EUR',
          to: 'CHF',
          rate: '0.9432',
          effective_date: '2028-03-04',
          source: 'SNB_BNS',
          path: 'direct',
        }),
      );
      const store = TestBed.inject(FxPricingSpotStore);

      const spot = await store.fetch('EUR', 'CHF', 'SNB_BNS');

      expect(spot?.rate).toBe('0.9432');
      expect(api['getSpotRate']).toHaveBeenCalledWith('EUR', 'CHF', 'SNB_BNS');
      expect(store.spot()?.effective_date).toBe('2028-03-04');
    });

    it('answers null with the error when there is no recent rate', async () => {
      api['getSpotRate'].mockReturnValue(problem('fx_rate_unavailable', 'No rate', 404));
      const store = TestBed.inject(FxPricingSpotStore);

      expect(await store.fetch('EUR', 'GBP')).toBeNull();
      expect(store.error()?.code).toBe('fx_rate_unavailable');
      expect(store.spot()).toBeNull();
    });
  });

  describe('FxPricingRepricingStore', () => {
    it('opens on the rate the proposal suggests and keeps the manual overrides by default', () => {
      const store = TestBed.inject(FxPricingRepricingStore);
      const list = breachedList();

      store.open(list, list.pending_proposal);

      expect(store.step()).toBe(0);
      expect(store.newRate()).toBe(0.98);
      expect(store.preserveOverrides()).toBe(true);
      expect(store.canContinue()).toBe(true);
    });

    it('starts from the pegged rate of a list without proposal', () => {
      const store = TestBed.inject(FxPricingRepricingStore);

      store.open(priceList(), null);

      expect(store.newRate()).toBe(0.94);
    });

    it('asks the diff of the affected items and moves to the second step', async () => {
      api['previewReprice'].mockReturnValue(wrap(repricePreview()));
      const store = TestBed.inject(FxPricingRepricingStore);
      store.open(breachedList(), proposal());

      const ok = await store.loadPreview();

      expect(ok).toBe(true);
      expect(api['previewReprice']).toHaveBeenCalledWith('pl-1', {
        new_fx_rate: 0.98,
        preserve_manual_overrides: true,
        proposal_id: null,
      });
      expect(store.step()).toBe(1);
      expect(store.rows()).toHaveLength(2);
      expect(store.summary()?.margin_breaches_after).toBe(1);
    });

    it('asks the diff again when the preserve toggle changes', async () => {
      api['previewReprice'].mockReturnValue(wrap(repricePreview()));
      const store = TestBed.inject(FxPricingRepricingStore);
      store.open(breachedList(), proposal());
      await store.loadPreview();

      await store.setPreserve(false);

      expect(store.preserveOverrides()).toBe(false);
      expect(api['previewReprice']).toHaveBeenLastCalledWith('pl-1', {
        new_fx_rate: 0.98,
        preserve_manual_overrides: false,
        proposal_id: null,
      });
      expect(api['previewReprice']).toHaveBeenCalledTimes(2);
      expect(store.step()).toBe(1);
    });

    it('forgets the diff when the rate changes', async () => {
      api['previewReprice'].mockReturnValue(wrap(repricePreview()));
      const store = TestBed.inject(FxPricingRepricingStore);
      store.open(breachedList(), proposal());
      await store.loadPreview();

      store.back();
      store.setRate(0.97);

      expect(store.step()).toBe(0);
      expect(store.preview()).toBeNull();
      expect(store.newRate()).toBe(0.97);
    });

    it('keeps the first step and the error when the preview is refused', async () => {
      api['previewReprice'].mockReturnValue(problem('fx_rate_invalid', 'Rate must be above zero'));
      const store = TestBed.inject(FxPricingRepricingStore);
      store.open(breachedList(), proposal());

      expect(await store.loadPreview()).toBe(false);
      expect(store.step()).toBe(0);
      expect(store.error()?.code).toBe('fx_rate_invalid');
    });

    it('applies the repricing with the proposal, which becomes applied, and keeps the result summary', async () => {
      api['previewReprice'].mockReturnValue(wrap(repricePreview()));
      api['applyReprice'].mockReturnValue(
        wrap({
          price_list: priceList({ pegged_fx_rate: '0.980000' }),
          price_list_id: 'pl-1',
          new_fx_rate: '0.980000',
          summary: repricePreview().summary,
        }),
      );
      const store = TestBed.inject(FxPricingRepricingStore);
      store.open(breachedList(), proposal());
      await store.loadPreview();
      store.toConfirm();

      const outcome = await store.apply();

      expect(outcome.ok).toBe(true);
      expect(store.step()).toBe(2);
      expect(api['applyReprice']).toHaveBeenCalledWith('pl-1', {
        new_fx_rate: 0.98,
        preserve_manual_overrides: true,
        proposal_id: 'pr-1',
      });
      expect(store.done()).toBe(true);
      expect(store.result()?.summary.auto_updated).toBe(1);
    });

    it('answers the refusal of the application and stays on the confirmation', async () => {
      api['applyReprice'].mockReturnValue(problem('proposal_not_pending', 'Already handled'));
      const store = TestBed.inject(FxPricingRepricingStore);
      store.open(breachedList(), proposal());
      store.toConfirm();

      const outcome = await store.apply();

      expect(outcome).toMatchObject({ ok: false, code: 'proposal_not_pending' });
      expect(store.done()).toBe(false);
      expect(store.applying()).toBe(false);
    });

    it('resets everything when the wizard closes', () => {
      const store = TestBed.inject(FxPricingRepricingStore);
      store.open(breachedList(), proposal());

      store.reset();

      expect(store.list()).toBeNull();
      expect(store.newRate()).toBeNull();
      expect(store.canContinue()).toBe(false);
    });
  });

  describe('FxPricingGuardStore', () => {
    it('evaluates the document and tells whether it is blocked', async () => {
      api['evaluateDocument'].mockReturnValue(wrap(blockedDocument()));
      const store = TestBed.inject(FxPricingGuardStore);

      await store.evaluate('QUOTE', 'q-1');

      expect(api['evaluateDocument']).toHaveBeenCalledWith('QUOTE', 'q-1');
      expect(store.blocked()).toBe(true);
      expect(store.blockingAlerts()).toBe(1);
      expect(store.lines()).toHaveLength(2);
      expect(store.byLine().get('l-1')?.margin_status).toBe('BREACHED');
      expect(store.byLine().get('l-2')?.margin_status).toBe('UNAVAILABLE');
    });

    it('does not block a document whose lines are on target', async () => {
      api['evaluateDocument'].mockReturnValue(wrap(marginDocument()));
      const store = TestBed.inject(FxPricingGuardStore);

      await store.evaluate('SALES_ORDER', 'o-1');

      expect(store.blocked()).toBe(false);
      expect(store.unavailable()).toBe(false);
    });

    it('leaves the document unguarded when the module is not available to the user', async () => {
      api['evaluateDocument'].mockReturnValue(problem('forbidden', 'No access', 403));
      const store = TestBed.inject(FxPricingGuardStore);

      expect(await store.evaluate('QUOTE', 'q-1')).toBe(false);

      expect(store.unavailable()).toBe(true);
      expect(store.blocked()).toBe(false);
    });

    it('evaluates the same document again after a save', async () => {
      api['evaluateDocument'].mockReturnValue(wrap(marginDocument()));
      const store = TestBed.inject(FxPricingGuardStore);
      await store.evaluate('QUOTE', 'q-1');

      await store.refresh();

      expect(api['evaluateDocument']).toHaveBeenCalledTimes(2);
      expect(api['evaluateDocument']).toHaveBeenLastCalledWith('QUOTE', 'q-1');
    });

    it('unlocks the document with the reason and evaluates it again', async () => {
      api['evaluateDocument']
        .mockReturnValueOnce(wrap(blockedDocument()))
        .mockReturnValueOnce(wrap(marginDocument()));
      api['unlockDocument'].mockReturnValue(wrap({ unlocked: 1, alerts: [] }));
      const store = TestBed.inject(FxPricingGuardStore);
      await store.evaluate('QUOTE', 'q-1');

      const outcome = await store.unlock('  Strategic customer, approved by the board  ');

      expect(outcome.ok).toBe(true);
      expect(api['unlockDocument']).toHaveBeenCalledWith(
        'QUOTE',
        'q-1',
        'Strategic customer, approved by the board',
      );
      expect(store.blocked()).toBe(false);
      expect(store.unlocking()).toBe(false);
    });

    it('answers the refusal of the unlock and keeps the document blocked', async () => {
      api['evaluateDocument'].mockReturnValue(wrap(blockedDocument()));
      api['unlockDocument'].mockReturnValue(problem('override_reason_required', 'Reason required'));
      const store = TestBed.inject(FxPricingGuardStore);
      await store.evaluate('QUOTE', 'q-1');

      const outcome = await store.unlock('too short');

      expect(outcome).toMatchObject({ ok: false, code: 'override_reason_required' });
      expect(store.blocked()).toBe(true);
      expect(api['evaluateDocument']).toHaveBeenCalledTimes(1);
    });

    it('evaluates the document again after the refusal 422 margin_below_minimum, and ignores other errors', async () => {
      api['evaluateDocument'].mockReturnValue(wrap(blockedDocument()));
      const store = TestBed.inject(FxPricingGuardStore);
      await store.evaluate('SALES_ORDER', 'o-1');
      api['evaluateDocument'].mockClear();

      const refusal = new HttpErrorResponse({
        status: 422,
        error: { code: 'margin_below_minimum' },
      });
      expect(store.handleRefusal(refusal)).toBe(true);
      expect(api['evaluateDocument']).toHaveBeenCalledWith('SALES_ORDER', 'o-1');

      api['evaluateDocument'].mockClear();
      expect(store.handleRefusal(new HttpErrorResponse({ status: 500, error: {} }))).toBe(false);
      expect(api['evaluateDocument']).not.toHaveBeenCalled();
    });

    it('forgets the document when the host closes it', async () => {
      api['evaluateDocument'].mockReturnValue(wrap(blockedDocument()));
      const store = TestBed.inject(FxPricingGuardStore);
      await store.evaluate('QUOTE', 'q-1');

      store.clear();

      expect(store.blocked()).toBe(false);
      expect(store.documentId()).toBeNull();
      expect(await store.refresh()).toBe(false);
    });
  });
});
