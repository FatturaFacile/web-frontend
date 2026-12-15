import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LotTraceabilityApiService, TranslateService } from '@core';
import {
  LotComplianceStatus,
  LotRecallDossierDto,
  StockLotDto,
  StockSerialDto,
  TraceabilityGraphNode,
  TraceabilityGraphPayload,
} from '@core/models/lot-traceability.models';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LotSerialRegistryComponent } from './lot-serial-registry.component';

function createMockLot(overrides: Partial<StockLotDto> = {}): StockLotDto {
  return {
    id: 'lot-1',
    stock_item_id: 'item-1',
    lot_number: 'LOT-2026-01',
    sku: 'SKU-01',
    item_name: 'Widget A',
    compliance_status: 'released',
    is_quarantined: false,
    on_hand_quantity: '25.0000',
    available_quantity: '25.0000',
    coa_reference: null,
    coa_original_name: null,
    ...overrides,
  };
}

function createMockSerial(overrides: Partial<StockSerialDto> = {}): StockSerialDto {
  return {
    id: 'serial-1',
    stock_item_id: 'item-1',
    lot_id: 'lot-1',
    serial_number: 'SN-2026-001',
    status: 'in_stock',
    compliance_status: 'released',
    sku: 'SKU-01',
    item_name: 'Widget A',
    lot_number: 'LOT-2026-01',
    warranty_months: 24,
    warranty_start_date: '2026-01-01',
    warranty_end_date: '2028-01-01',
    warranty_terms: 'Standard 24m warranty',
    ...overrides,
  };
}

function createMockGraph(overrides: Partial<TraceabilityGraphPayload> = {}): TraceabilityGraphPayload {
  return {
    root: {
      id: 'lot-1',
      node_id: 'lot:lot-1',
      type: 'lot',
      label: 'LOT-2026-01',
      code: 'LOT-2026-01',
      compliance_status: 'released',
    },
    direction: 'both',
    nodes: [],
    edges: [],
    summary: {
      total_nodes: 1,
      total_edges: 0,
      upstream_depth: 0,
      downstream_depth: 0,
      raw_material_lots_count: 0,
      production_orders_count: 0,
      affected_lots_count: 1,
      affected_serials_count: 0,
      affected_customers_count: 0,
      affected_ddts_count: 0,
      affected_invoices_count: 0,
      blocked_or_quarantined_count: 0,
      elapsed_ms: 4,
    },
    ...overrides,
  };
}

function createMockDossier(overrides: Partial<LotRecallDossierDto> = {}): LotRecallDossierDto {
  return {
    lot_id: 'lot-1',
    lot_number: 'LOT-2026-01',
    quarantined: false,
    compliance_status: 'released',
    generated_at: '2026-11-29T12:00:00Z',
    affected_lots: [],
    customers: [],
    totals: { lots: 1, on_hand: '25.0000', delivered: '0.0000' },
    kpis: {
      total_received: '25.0000',
      total_produced: '0.0000',
      total_consumed_in_production: '0.0000',
      total_shipped: '0.0000',
      remaining_on_hand: '25.0000',
      remaining_available: '25.0000',
      quarantined_or_blocked_qty: '0.0000',
      affected_lots_count: 1,
      affected_serials_count: 0,
      affected_customers_count: 0,
      affected_ddts_count: 0,
      affected_invoices_count: 0,
    },
    warehouse_breakdown: [],
    customer_deliveries: [],
    affected_serials: [],
    ...overrides,
  };
}

describe('LotSerialRegistryComponent', () => {
  let fixture: ComponentFixture<LotSerialRegistryComponent>;
  let component: LotSerialRegistryComponent;

  const apiMock = {
    listLots: vi.fn(),
    listSerials: vi.fn(),
    lookupWarranty: vi.fn(),
    getLot: vi.fn(),
    getSerial: vi.fn(),
    getLotGraph: vi.fn(),
    getSerialGraph: vi.fn(),
    getLotRecallReport: vi.fn(),
    getSerialRecallReport: vi.fn(),
    executeLotRecall: vi.fn(),
    exportLotRecall: vi.fn(),
    blockLot: vi.fn(),
    blockSerial: vi.fn(),
    releaseLot: vi.fn(),
    releaseSerial: vi.fn(),
    uploadLotCoa: vi.fn(),
    downloadLotCoa: vi.fn(),
    updateWarranty: vi.fn(),
  };

  const messageMock = {
    warning: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    apiMock.listLots.mockReturnValue(of({ data: [createMockLot()] }));
    apiMock.listSerials.mockReturnValue(of({ data: [createMockSerial()] }));
    apiMock.lookupWarranty.mockReturnValue(of(createMockSerial()));
    apiMock.getLot.mockReturnValue(of(createMockLot()));
    apiMock.getSerial.mockReturnValue(of(createMockSerial()));
    apiMock.getLotGraph.mockReturnValue(of(createMockGraph()));
    apiMock.getSerialGraph.mockReturnValue(
      of(createMockGraph({ root: { id: 'serial-1', node_id: 'serial:serial-1', type: 'serial', label: 'SN-2026-001', code: 'SN-2026-001', compliance_status: 'released' } })),
    );
    apiMock.getLotRecallReport.mockReturnValue(of(createMockDossier()));
    apiMock.getSerialRecallReport.mockReturnValue(
      of(createMockDossier({ subject_type: 'serial', serial_id: 'serial-1', serial_number: 'SN-2026-001' })),
    );
    apiMock.executeLotRecall.mockReturnValue(
      of(createMockDossier({ quarantined: true, compliance_status: 'quarantine' })),
    );
    apiMock.exportLotRecall.mockReturnValue(of(new Blob(['csv-data'], { type: 'text/csv' })));
    apiMock.blockLot.mockReturnValue(
      of(createMockLot({ compliance_status: 'blocked', is_quarantined: true })),
    );
    apiMock.blockSerial.mockReturnValue(
      of(createMockSerial({ compliance_status: 'blocked', is_restricted: true })),
    );
    apiMock.releaseLot.mockReturnValue(
      of(createMockLot({ compliance_status: 'released', is_quarantined: false })),
    );
    apiMock.releaseSerial.mockReturnValue(
      of(createMockSerial({ compliance_status: 'released', is_restricted: false })),
    );
    apiMock.uploadLotCoa.mockReturnValue(
      of(createMockLot({ has_coa: true, coa_reference: 'COA-001' })),
    );
    apiMock.downloadLotCoa.mockReturnValue(of(new Blob(['pdf-bytes'], { type: 'application/pdf' })));
    apiMock.updateWarranty.mockReturnValue(of(createMockSerial({ warranty_months: 36 })));

    await TestBed.configureTestingModule({
      imports: [LotSerialRegistryComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LotTraceabilityApiService, useValue: apiMock },
        { provide: NzMessageService, useValue: messageMock },
        {
          provide: TranslateService,
          useValue: {
            instant: (k: string) => k,
            translate: (k: string) => k,
            stream: (k: string) => of(k),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LotSerialRegistryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Initialization and Data Loading', () => {
    it('loads lots and serials on init and defaults graph/recall target to first lot', () => {
      expect(component.lots().length).toBe(1);
      expect(component.serials().length).toBe(1);
      expect(component.lotsLoading()).toBe(false);
      expect(component.serialsLoading()).toBe(false);
      expect(component.graphTargetType()).toBe('lot');
      expect(component.graphTargetId()).toBe('lot-1');
      expect(component.recallSubjectType()).toBe('lot');
      expect(component.recallSubjectId()).toBe('lot-1');
    });

    it('passes search and filter params when loading lots and preserves existing graphTargetId', () => {
      component.lotSearch.set('LOT-99');
      component.lotComplianceFilter.set('quarantine');
      component.graphTargetId.set('existing-id');
      apiMock.listLots.mockReturnValueOnce(of({ data: [createMockLot({ id: 'lot-2' })] }));

      component.loadLots();

      expect(apiMock.listLots).toHaveBeenCalledWith({
        search: 'LOT-99',
        compliance_status: 'quarantine',
        per_page: 50,
      });
      expect(component.graphTargetId()).toBe('existing-id');
      expect(component.lots()[0].id).toBe('lot-2');
    });

    it('handles undefined data and error responses when loading lots', () => {
      apiMock.listLots.mockReturnValueOnce(of({}));
      component.loadLots();
      expect(component.lots()).toEqual([]);
      expect(component.lotsLoading()).toBe(false);

      apiMock.listLots.mockReturnValueOnce(throwError(() => new Error('Network error')));
      component.loadLots();
      expect(component.lotsLoading()).toBe(false);
    });

    it('passes search and filter params when loading serials and handles empty/error responses', () => {
      component.serialSearch.set('SN-55');
      component.serialLifecycleFilter.set('shipped');
      component.serialComplianceFilter.set('blocked');
      component.loadSerials();

      expect(apiMock.listSerials).toHaveBeenCalledWith({
        search: 'SN-55',
        status: 'shipped',
        compliance_status: 'blocked',
        per_page: 50,
      });

      apiMock.listSerials.mockReturnValueOnce(of({}));
      component.loadSerials();
      expect(component.serials()).toEqual([]);

      apiMock.listSerials.mockReturnValueOnce(throwError(() => new Error('Server error')));
      component.loadSerials();
      expect(component.serialsLoading()).toBe(false);
    });
  });

  describe('Warranty Lookup & Inspection Drawer', () => {
    it('clears result and skips API call when warranty lookup input is blank', () => {
      component.warrantyLookupResult.set(createMockSerial());
      component.warrantyLookupInput.set('   ');

      component.lookupWarranty();

      expect(component.warrantyLookupResult()).toBeNull();
      expect(apiMock.lookupWarranty).not.toHaveBeenCalled();
    });

    it('looks up warranty, opens serial drawer, and handles lookup error', () => {
      const foundSerial = createMockSerial({ id: 'serial-99', serial_number: 'SN-99' });
      apiMock.lookupWarranty.mockReturnValueOnce(of(foundSerial));
      apiMock.getSerial.mockReturnValueOnce(of(foundSerial));
      component.warrantyLookupInput.set(' SN-99 ');

      component.lookupWarranty();

      expect(apiMock.lookupWarranty).toHaveBeenCalledWith('SN-99');
      expect(component.warrantyLookupResult()).toEqual(foundSerial);
      expect(component.selectedSerial()).toEqual(foundSerial);
      expect(component.drawerVisible()).toBe(true);

      apiMock.lookupWarranty.mockReturnValueOnce(throwError(() => new Error('Not found')));
      component.lookupWarranty();

      expect(component.warrantyLookupResult()).toBeNull();
      expect(messageMock.warning).toHaveBeenCalledWith('INVENTORY.TRACEABILITY.WARRANTY_NONE');
    });

    it('inspects a lot and fetches full lot details, then closes drawer', () => {
      const summaryLot = createMockLot({ id: 'lot-1' });
      const fullLot = createMockLot({ id: 'lot-1', notes: 'Full details' });
      apiMock.getLot.mockReturnValueOnce(of(fullLot));

      component.inspectLot(summaryLot);

      expect(component.selectedSerial()).toBeNull();
      expect(component.drawerVisible()).toBe(true);
      expect(apiMock.getLot).toHaveBeenCalledWith('lot-1');
      expect(component.selectedLot()).toEqual(fullLot);

      component.closeDrawer();
      expect(component.drawerVisible()).toBe(false);
    });

    it('inspects a serial with null warranty fields using form defaults', () => {
      const minimalSerial = createMockSerial({
        warranty_months: null,
        warranty_start_date: null,
        warranty_end_date: null,
        warranty_terms: null,
      });
      apiMock.getSerial.mockReturnValueOnce(of(minimalSerial));

      component.inspectSerial(minimalSerial);

      expect(component.selectedLot()).toBeNull();
      expect(component.drawerVisible()).toBe(true);
      expect(component.warrantyForm.getRawValue()).toEqual({
        warranty_months: 24,
        warranty_start_date: '',
        warranty_end_date: '',
        warranty_terms: '',
      });
    });
  });

  describe('Genealogy DAG & Computed Nodes', () => {
    it('computes upstream, root, and downstream nodes from graphData', () => {
      expect(component.upstreamNodes()).toEqual([]);
      expect(component.rootNodes()).toEqual([]);
      expect(component.downstreamNodes()).toEqual([]);

      const upNode: TraceabilityGraphNode = {
        id: 'n1',
        entity_id: 'raw-1',
        node_type: 'raw_lot',
        direction: 'upstream',
        level: 1,
        label: 'RAW-1',
        compliance_status: 'released',
        is_quarantined: false,
      };
      const rootNode: TraceabilityGraphNode = {
        id: 'n2',
        entity_id: 'lot-1',
        node_type: 'finished_lot',
        direction: 'root',
        level: 0,
        label: 'LOT-1',
        compliance_status: 'released',
        is_quarantined: false,
      };
      const downNode: TraceabilityGraphNode = {
        id: 'n3',
        entity_id: 'serial-1',
        node_type: 'serial',
        direction: 'downstream',
        level: 1,
        label: 'SN-1',
        compliance_status: 'blocked',
        is_quarantined: true,
      };

      component.graphData.set(createMockGraph({ nodes: [upNode, rootNode, downNode] }));

      expect(component.upstreamNodes()).toEqual([upNode]);
      expect(component.rootNodes()).toEqual([rootNode]);
      expect(component.downstreamNodes()).toEqual([downNode]);
    });

    it('opens genealogy for lot and serial, skips load when targetId is empty, and handles errors', () => {
      component.openGenealogy('lot', 'lot-1');
      expect(component.activeTabIndex()).toBe(2);
      expect(apiMock.getLotGraph).toHaveBeenCalledWith('lot-1', 'both');
      expect(component.graphLoading()).toBe(false);

      component.graphDirection.set('forward');
      component.openGenealogy('serial', 'serial-1');
      expect(apiMock.getSerialGraph).toHaveBeenCalledWith('serial-1', 'forward');

      apiMock.getSerialGraph.mockReturnValueOnce(throwError(() => new Error('Graph error')));
      component.loadGraph();
      expect(component.graphLoading()).toBe(false);

      component.graphTargetId.set('');
      apiMock.getSerialGraph.mockClear();
      apiMock.getLotGraph.mockClear();
      component.loadGraph();
      expect(apiMock.getSerialGraph).not.toHaveBeenCalled();
      expect(apiMock.getLotGraph).not.toHaveBeenCalled();
    });

    it('inspects serial, lot, and non-entity graph nodes appropriately', () => {
      component.inspectGraphNode({
        id: 'n-serial',
        entity_id: 'serial-1',
        node_type: 'serial',
        direction: 'downstream',
        level: 1,
        label: 'SN-1',
        compliance_status: 'released',
        is_quarantined: false,
      });
      expect(apiMock.getSerial).toHaveBeenCalledWith('serial-1');

      component.inspectGraphNode({
        id: 'n-lot',
        entity_id: 'lot-2',
        node_type: 'intermediate_lot',
        direction: 'upstream',
        level: 1,
        label: 'INT-2',
        compliance_status: 'released',
        is_quarantined: false,
      });
      expect(apiMock.getLot).toHaveBeenCalledWith('lot-2');

      apiMock.getSerial.mockClear();
      apiMock.getLot.mockClear();
      component.inspectGraphNode({
        id: 'n-cust',
        entity_id: 'cust-1',
        node_type: 'customer',
        direction: 'downstream',
        level: 2,
        label: 'Acme Corp',
        compliance_status: 'released',
        is_quarantined: false,
      });
      expect(apiMock.getSerial).not.toHaveBeenCalled();
      expect(apiMock.getLot).not.toHaveBeenCalled();
    });
  });

  describe('Recall Dossier & Export', () => {
    it('loads recall dossier for lot and serial, skips empty id, and handles errors', () => {
      component.openRecall('lot', 'lot-1');
      expect(component.activeTabIndex()).toBe(3);
      expect(apiMock.getLotRecallReport).toHaveBeenCalledWith('lot-1');
      expect(component.recallLoading()).toBe(false);

      component.openRecall('serial', 'serial-1');
      expect(apiMock.getSerialRecallReport).toHaveBeenCalledWith('serial-1');

      apiMock.getSerialRecallReport.mockReturnValueOnce(throwError(() => new Error('Recall error')));
      component.loadRecallDossier();
      expect(component.recallLoading()).toBe(false);

      component.recallSubjectId.set('');
      apiMock.getSerialRecallReport.mockClear();
      apiMock.getLotRecallReport.mockClear();
      component.loadRecallDossier();
      expect(apiMock.getSerialRecallReport).not.toHaveBeenCalled();
      expect(apiMock.getLotRecallReport).not.toHaveBeenCalled();
    });

    it('triggers recall quarantine for lots and guards against serial or empty subject', () => {
      component.recallSubjectType.set('serial');
      component.recallSubjectId.set('serial-1');
      component.triggerRecallQuarantine();
      expect(apiMock.executeLotRecall).not.toHaveBeenCalled();

      component.recallSubjectType.set('lot');
      component.recallSubjectId.set('');
      component.triggerRecallQuarantine();
      expect(apiMock.executeLotRecall).not.toHaveBeenCalled();

      component.recallSubjectId.set('lot-1');
      component.triggerRecallQuarantine();
      expect(apiMock.executeLotRecall).toHaveBeenCalledWith('lot-1', {
        quarantine: true,
        compliance_status: 'quarantine',
        cascade_downstream: true,
        reason: 'Recall dossier precautionary quarantine',
      });
      expect(component.recallDossier()?.quarantined).toBe(true);
      expect(component.recallLoading()).toBe(false);

      apiMock.executeLotRecall.mockReturnValueOnce(throwError(() => new Error('Quarantine failed')));
      component.triggerRecallQuarantine();
      expect(component.recallLoading()).toBe(false);
    });

    it('exports recall dossier as csv/pdf and skips when no lotId is available', () => {
      component.recallDossier.set(null);
      component.recallSubjectId.set('');
      component.exportRecall('csv');
      expect(apiMock.exportLotRecall).not.toHaveBeenCalled();

      const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
      const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

      component.recallSubjectId.set('lot-1');
      component.exportRecall('csv');
      expect(apiMock.exportLotRecall).toHaveBeenCalledWith('lot-1', 'csv');
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-url');

      component.recallDossier.set(createMockDossier({ lot_id: 'lot-9', lot_number: 'LOT-9' }));
      component.exportRecall('pdf');
      expect(apiMock.exportLotRecall).toHaveBeenCalledWith('lot-9', 'pdf');
    });
  });

  describe('Precautionary Block & Release', () => {
    it('does not submit block when form is invalid', () => {
      component.openBlockModal('lot', 'lot-1', 'LOT-2026-01');
      expect(component.blockModalVisible()).toBe(true);
      component.blockForm.patchValue({ reason: 'ab' }); // minLength(3)

      component.submitBlock();

      expect(component.blockForm.invalid).toBe(true);
      expect(apiMock.blockLot).not.toHaveBeenCalled();
    });

    it('submits lot block, updates selectedLot, reloads graph/recall when present, and handles errors', () => {
      const lot = createMockLot({ id: 'lot-1' });
      component.selectedLot.set(lot);
      component.graphData.set(createMockGraph());
      component.recallDossier.set(createMockDossier());

      component.openBlockModal('lot', 'lot-1', 'LOT-2026-01');
      component.blockForm.patchValue({
        compliance_status: 'quarantine',
        reason: 'Contamination suspected',
        cascade_downstream: false,
      });

      component.submitBlock();

      expect(apiMock.blockLot).toHaveBeenCalledWith('lot-1', {
        compliance_status: 'quarantine',
        reason: 'Contamination suspected',
        cascade_downstream: false,
      });
      expect(component.blockSubmitting()).toBe(false);
      expect(component.blockModalVisible()).toBe(false);
      expect(component.selectedLot()?.compliance_status).toBe('blocked');
      expect(apiMock.getLotGraph).toHaveBeenCalled();
      expect(apiMock.getLotRecallReport).toHaveBeenCalled();

      apiMock.blockLot.mockReturnValueOnce(throwError(() => new Error('Block failed')));
      component.openBlockModal('lot', 'lot-1', 'LOT-2026-01');
      component.blockForm.patchValue({ reason: 'Valid reason' });
      component.submitBlock();
      expect(component.blockSubmitting()).toBe(false);
    });

    it('submits serial block, updates selectedSerial, reloads graph if present, and handles errors', () => {
      const serial = createMockSerial({ id: 'serial-1' });
      component.selectedSerial.set(serial);
      component.graphData.set(createMockGraph());

      component.openBlockModal('serial', 'serial-1', 'SN-2026-001');
      component.blockForm.patchValue({ reason: 'Defective unit' });
      component.submitBlock();

      expect(apiMock.blockSerial).toHaveBeenCalledWith('serial-1', {
        compliance_status: 'blocked',
        reason: 'Defective unit',
        cascade_downstream: true,
      });
      expect(component.selectedSerial()?.compliance_status).toBe('blocked');
      expect(component.blockModalVisible()).toBe(false);
      expect(apiMock.getLotGraph).toHaveBeenCalled();

      apiMock.blockSerial.mockReturnValueOnce(throwError(() => new Error('Serial block failed')));
      component.openBlockModal('serial', 'serial-1', 'SN-2026-001');
      component.blockForm.patchValue({ reason: 'Defective unit' });
      component.submitBlock();
      expect(component.blockSubmitting()).toBe(false);
    });

    it('releases lot and serial and updates selected items when matching', () => {
      const lot = createMockLot({ id: 'lot-1', compliance_status: 'blocked' });
      component.selectedLot.set(lot);
      component.releaseLot(lot);
      expect(apiMock.releaseLot).toHaveBeenCalledWith('lot-1', { cascade_downstream: true });
      expect(component.selectedLot()?.compliance_status).toBe('released');

      const serial = createMockSerial({ id: 'serial-1', compliance_status: 'blocked' });
      component.selectedSerial.set(serial);
      component.releaseSerial(serial);
      expect(apiMock.releaseSerial).toHaveBeenCalledWith('serial-1');
      expect(component.selectedSerial()?.compliance_status).toBe('released');
    });
  });

  describe('COA Upload/Download & Warranty Update', () => {
    it('uploads COA when file is selected and skips when no file is present', () => {
      const lot = createMockLot({ id: 'lot-1', coa_reference: 'REF-1' });
      const emptyEvent = { target: { files: [] } } as unknown as Event;
      component.onCoaFileSelected(emptyEvent, lot);
      expect(apiMock.uploadLotCoa).not.toHaveBeenCalled();

      const file = new File(['content'], 'coa.pdf', { type: 'application/pdf' });
      const fileEvent = { target: { files: [file] } } as unknown as Event;
      component.onCoaFileSelected(fileEvent, lot);

      expect(apiMock.uploadLotCoa).toHaveBeenCalledWith('lot-1', file, 'REF-1');
      expect(component.selectedLot()?.has_coa).toBe(true);
    });

    it('downloads COA with original name or fallback filename', () => {
      const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:coa-url');
      const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

      component.downloadCoa(createMockLot({ id: 'lot-1', coa_original_name: 'custom-coa.pdf' }));
      expect(apiMock.downloadLotCoa).toHaveBeenCalledWith('lot-1');
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:coa-url');

      component.downloadCoa(createMockLot({ id: 'lot-1', lot_number: 'LOT-FALLBACK', coa_original_name: null }));
      expect(apiMock.downloadLotCoa).toHaveBeenCalledTimes(2);
    });

    it('saves warranty when valid and skips when no serial selected or form invalid', () => {
      component.selectedSerial.set(null);
      component.saveWarranty();
      expect(apiMock.updateWarranty).not.toHaveBeenCalled();

      component.selectedSerial.set(createMockSerial({ id: 'serial-1' }));
      component.warrantyForm.patchValue({ warranty_months: 0 });
      component.saveWarranty();
      expect(apiMock.updateWarranty).not.toHaveBeenCalled();

      component.warrantyForm.patchValue({
        warranty_months: 36,
        warranty_start_date: '2026-01-01',
        warranty_end_date: '2029-01-01',
        warranty_terms: 'Extended terms',
      });
      component.saveWarranty();
      expect(apiMock.updateWarranty).toHaveBeenCalledWith('serial-1', {
        warranty_months: 36,
        warranty_start_date: '2026-01-01',
        warranty_end_date: '2029-01-01',
        warranty_terms: 'Extended terms',
      });
      expect(component.selectedSerial()?.warranty_months).toBe(36);

      component.warrantyForm.patchValue({
        warranty_months: 12,
        warranty_start_date: '',
        warranty_end_date: '',
        warranty_terms: '',
      });
      component.saveWarranty();
      expect(apiMock.updateWarranty).toHaveBeenCalledWith('serial-1', {
        warranty_months: 12,
        warranty_start_date: undefined,
        warranty_end_date: undefined,
        warranty_terms: undefined,
      });
    });
  });

  describe('Status Formatting Helpers', () => {
    it('maps complianceColor for all compliance statuses and fallback', () => {
      const cases: [LotComplianceStatus | string | undefined, string][] = [
        ['released', 'green'],
        ['quarantine', 'orange'],
        ['blocked', 'red'],
        ['expired', 'volcano'],
        ['unknown', 'default'],
        [undefined, 'default'],
      ];
      for (const [status, expected] of cases) {
        expect(component.complianceColor(status)).toBe(expected);
      }
    });

    it('maps complianceLabelKey for all compliance statuses and fallback', () => {
      expect(component.complianceLabelKey('quarantine')).toBe('INVENTORY.TRACEABILITY.STATUS_QUARANTINE');
      expect(component.complianceLabelKey('blocked')).toBe('INVENTORY.TRACEABILITY.STATUS_BLOCKED');
      expect(component.complianceLabelKey('expired')).toBe('INVENTORY.TRACEABILITY.STATUS_EXPIRED');
      expect(component.complianceLabelKey('released')).toBe('INVENTORY.TRACEABILITY.STATUS_RELEASED');
      expect(component.complianceLabelKey(undefined)).toBe('INVENTORY.TRACEABILITY.STATUS_RELEASED');
    });

    it('maps serialLifecycleLabelKey for all lifecycle statuses and fallback', () => {
      const cases: [string | undefined, string][] = [
        ['reserved', 'INVENTORY.TRACEABILITY.SERIAL_RESERVED'],
        ['shipped', 'INVENTORY.TRACEABILITY.SERIAL_SHIPPED'],
        ['delivered', 'INVENTORY.TRACEABILITY.SERIAL_DELIVERED'],
        ['returned', 'INVENTORY.TRACEABILITY.SERIAL_RETURNED'],
        ['scrapped', 'INVENTORY.TRACEABILITY.SERIAL_SCRAPPED'],
        ['in_repair', 'INVENTORY.TRACEABILITY.SERIAL_IN_REPAIR'],
        ['in_stock', 'INVENTORY.TRACEABILITY.SERIAL_IN_STOCK'],
        [undefined, 'INVENTORY.TRACEABILITY.SERIAL_IN_STOCK'],
      ];
      for (const [status, expected] of cases) {
        expect(component.serialLifecycleLabelKey(status)).toBe(expected);
      }
    });

    it('identifies restricted graph nodes accurately', () => {
      const baseNode: TraceabilityGraphNode = {
        id: 'n1',
        entity_id: 'e1',
        node_type: 'raw_lot',
        direction: 'upstream',
        level: 1,
        label: 'Node',
        compliance_status: 'released',
        is_quarantined: false,
      };

      expect(component.isNodeRestricted({ ...baseNode, compliance_status: 'released' })).toBe(false);
      expect(component.isNodeRestricted({ ...baseNode, compliance_status: 'quarantine' })).toBe(true);
      expect(component.isNodeRestricted({ ...baseNode, compliance_status: 'blocked' })).toBe(true);
      expect(component.isNodeRestricted({ ...baseNode, compliance_status: 'expired' })).toBe(true);
    });
  });
});
