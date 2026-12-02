import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  AdrEnvelope,
  AdrEvaluation,
  AdrProfile,
  AdrSdsAudience,
  AdrSdsRevision,
  DangerousGoodsApiService,
} from '@core';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdrPanelStore, AdrProfileStore, AdrSimulatorStore } from './dangerous-goods.stores';

const envelope = <T>(data: T): Observable<AdrEnvelope<T>> =>
  of({ success: true, message: 'ok', data });

const revision = (
  id: string,
  status: AdrSdsRevision['status'],
  language: AdrSdsRevision['language'] = 'it',
): AdrSdsRevision => ({
  id,
  product_id: 'prod1',
  version_number: id,
  revision_date: '2026-10-01',
  effective_date: null,
  language,
  file_name: 'sheet.pdf',
  file_hash_sha256: 'f'.repeat(64),
  reach_compliant: true,
  opchim_compliant: false,
  is_extended_sds: false,
  change_summary: null,
  status,
  published_by_user_id: null,
  published_at: null,
});

const evaluation = (total: number, overrides: Partial<AdrEvaluation> = {}): AdrEvaluation => ({
  language: 'it',
  points: {
    total_points: total,
    threshold: 1000,
    requires_full_adr: total > 1000,
    is_1000_points_exempt: total <= 1000,
    has_category_zero: false,
    category_breakdown: [],
    restrictive_tunnel_code: null,
    limited_quantity_gross_kg: 0,
    limited_quantity_limit_exceeded: false,
  },
  mixed_loading: { has_prohibited: false, has_conditional: false, violations: [] },
  driver: { checked: false, valid: null },
  vehicle: { checked: false, valid: null },
  lines: [],
  statements: [],
  requirements: [],
  warnings: [],
  blocked: false,
  has_dangerous_goods: true,
  ...overrides,
});

describe('dangerous goods stores', () => {
  const api = {
    getProfile: vi.fn(),
    saveProfile: vi.fn(),
    listRevisions: vi.fn(),
    uploadRevision: vi.fn(),
    getAudience: vi.fn(),
    publishRevision: vi.fn(),
    getDeliveryNoteSummary: vi.fn(),
    listDrivers: vi.fn(),
    listVehicles: vi.fn(),
    assignTransport: vi.fn(),
    downloadInstructions: vi.fn(),
    simulate: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: DangerousGoodsApiService, useValue: api },
        AdrPanelStore,
        AdrProfileStore,
        AdrSimulatorStore,
      ],
    });
  });

  describe('AdrProfileStore SDS publish workflow', () => {
    const audience: AdrSdsAudience = { eligible_customers: 12, will_receive: 9, customer_ids: [] };

    const loaded = async (): Promise<InstanceType<typeof AdrProfileStore>> => {
      api['getProfile'].mockReturnValue(envelope<AdrProfile | null>(null));
      api['listRevisions'].mockReturnValue(
        envelope([
          revision('old', 'active'),
          revision('new', 'draft'),
          revision('de-active', 'active', 'de'),
        ]),
      );
      const store = TestBed.inject(AdrProfileStore);
      await store.load('prod1');
      return store;
    };

    it('loads the profile form and the revisions of the product', async () => {
      const store = await loaded();
      expect(store.revisions()).toHaveLength(3);
      expect(store.drafts().map((item) => item.id)).toEqual(['new']);
      expect(store.form().is_dangerous_good).toBe(false);
    });

    it('asks the audience before publishing and shows the count of customers that will receive the sheet', async () => {
      const store = await loaded();
      api['getAudience'].mockReturnValue(envelope(audience));

      const outcome = await store.previewPublication('new');

      expect(outcome.ok).toBe(true);
      expect(store.publishCount()).toBe(9);
      expect(store.audienceFor()).toBe('new');
      expect(api['publishRevision']).not.toHaveBeenCalled();
    });

    it('publishes only after the confirmation and supersedes the active revision of the same language', async () => {
      const store = await loaded();
      api['getAudience'].mockReturnValue(envelope(audience));
      api['publishRevision'].mockReturnValue(
        envelope({ ...revision('new', 'active'), published_at: '2026-10-02T10:00:00Z' }),
      );

      await store.previewPublication('new');
      const outcome = await store.confirmPublication();

      const byId = Object.fromEntries(store.revisions().map((item) => [item.id, item.status]));
      expect(outcome.ok).toBe(true);
      expect(api['publishRevision']).toHaveBeenCalledWith('new');
      expect(byId).toEqual({ old: 'superseded', new: 'active', 'de-active': 'active' });
      expect(store.audience()).toBeNull();
      expect(store.audienceFor()).toBeNull();
    });

    it('does nothing when the confirmation arrives without a previewed revision', async () => {
      const store = await loaded();

      const outcome = await store.confirmPublication();

      expect(outcome.ok).toBe(true);
      expect(api['publishRevision']).not.toHaveBeenCalled();
    });

    it('drops the audience when the user cancels', async () => {
      const store = await loaded();
      api['getAudience'].mockReturnValue(envelope(audience));
      await store.previewPublication('new');

      store.cancelPublication();

      expect(store.audience()).toBeNull();
      expect(store.audienceFor()).toBeNull();
      expect(store.publishCount()).toBe(0);
    });

    it('keeps the draft and returns the localised refusal when the publication fails', async () => {
      const store = await loaded();
      api['getAudience'].mockReturnValue(envelope(audience));
      api['publishRevision'].mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { code: 'SDS_REVISION_NOT_DRAFT', detail: 'Already published' },
            }),
        ),
      );
      await store.previewPublication('new');

      const outcome = await store.confirmPublication();

      expect(outcome.ok).toBe(false);
      expect(outcome.problem).toMatchObject({
        code: 'SDS_REVISION_NOT_DRAFT',
        detail: 'Already published',
      });
      expect(store.revisions().find((item) => item.id === 'new')?.status).toBe('draft');
    });

    it('saves the profile with the canonical UFI', async () => {
      const store = await loaded();
      api['saveProfile'].mockImplementation((_: string, payload: { ufi_code: string | null }) =>
        envelope({
          ...({} as AdrProfile),
          ghs_pictograms: [],
          hazard_statements: [],
          precautionary_statements: [],
          cas_numbers: [],
          ec_numbers: [],
          id: 'p1',
          product_id: 'prod1',
          ufi_code: payload.ufi_code,
        } as AdrProfile),
      );
      store.patchForm({
        is_dangerous_good: true,
        adr_un_catalog_id: 'un1',
        ufi_code: 'ab12cd34ef56gh78',
      });

      const outcome = await store.save();

      expect(outcome.ok).toBe(true);
      expect(api['saveProfile']).toHaveBeenCalledWith(
        'prod1',
        expect.objectContaining({ ufi_code: 'AB12-CD34-EF56-GH78' }),
      );
    });
  });

  describe('AdrPanelStore', () => {
    it('loads the evaluation with the drivers and the vehicles', async () => {
      api['getDeliveryNoteSummary'].mockReturnValue(envelope(evaluation(640)));
      api['listDrivers'].mockReturnValue(envelope([]));
      api['listVehicles'].mockReturnValue(envelope([]));
      const store = TestBed.inject(AdrPanelStore);

      await store.load('n1', 'de');

      expect(api['getDeliveryNoteSummary']).toHaveBeenCalledWith('n1', 'de');
      expect(store.evaluation()?.points.total_points).toBe(640);
      expect(store.visible()).toBe(true);
      expect(store.view().blocked).toBe(false);
    });

    it('hides the panel when the delivery note carries no dangerous goods', async () => {
      api['getDeliveryNoteSummary'].mockReturnValue(
        envelope(evaluation(0, { has_dangerous_goods: false })),
      );
      api['listDrivers'].mockReturnValue(envelope([]));
      api['listVehicles'].mockReturnValue(envelope([]));
      const store = TestBed.inject(AdrPanelStore);

      await store.load('n1');

      expect(store.visible()).toBe(false);
    });

    it('re-evaluates the check after the driver and the vehicle are assigned', async () => {
      api['getDeliveryNoteSummary'].mockReturnValue(envelope(evaluation(1200)));
      api['listDrivers'].mockReturnValue(envelope([]));
      api['listVehicles'].mockReturnValue(envelope([]));
      api['assignTransport'].mockReturnValue(
        envelope(
          evaluation(1200, { driver: { checked: true, valid: true, certificate_id: 'd1' } }),
        ),
      );
      const store = TestBed.inject(AdrPanelStore);
      await store.load('n1');

      await store.assign('d1', 'v1');

      expect(api['assignTransport']).toHaveBeenCalledWith('n1', 'd1', 'v1');
      expect(store.evaluation()?.driver.valid).toBe(true);
      expect(store.driverId()).toBe('d1');
    });

    it('keeps the error of a failed load', async () => {
      api['getDeliveryNoteSummary'].mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 404,
              error: { code: 'DELIVERY_NOTE_NOT_FOUND', detail: 'Not found' },
            }),
        ),
      );
      api['listDrivers'].mockReturnValue(envelope([]));
      api['listVehicles'].mockReturnValue(envelope([]));
      const store = TestBed.inject(AdrPanelStore);

      await store.load('missing');

      expect(store.error()?.code).toBe('DELIVERY_NOTE_NOT_FOUND');
      expect(store.evaluation()).toBeNull();
    });
  });

  describe('AdrSimulatorStore', () => {
    it('sends only the complete lines with the date and the language', async () => {
      api['simulate'].mockReturnValue(envelope(evaluation(300)));
      const store = TestBed.inject(AdrSimulatorStore);
      store.updateLine(0, { product_id: 'p1', quantity: 20, unit: 'kg' });
      store.addLine();
      store.patch({ date: new Date(2026, 9, 5), language: 'fr' });

      expect(store.canRun()).toBe(true);
      await store.run();

      expect(api['simulate']).toHaveBeenCalledWith({
        items: [{ product_id: 'p1', quantity: 20, unit: 'kg' }],
        driver_certificate_id: null,
        vehicle_profile_id: null,
        date: '2026-10-05',
        language: 'fr',
      });
      expect(store.result()?.points.total_points).toBe(300);
    });

    it('cannot run without a complete line and always keeps one editable line', () => {
      const store = TestBed.inject(AdrSimulatorStore);

      expect(store.canRun()).toBe(false);
      store.removeLine(0);
      expect(store.lines()).toHaveLength(1);
    });
  });
});
