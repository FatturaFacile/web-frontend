import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { LotTraceabilityApiService } from './lot-traceability-api.service';

describe('LotTraceabilityApiService', () => {
  let service: LotTraceabilityApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), LotTraceabilityApiService],
    });
    service = TestBed.inject(LotTraceabilityApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lists lots with compliance_status and search filters', () => {
    service.listLots({ search: 'LOT-01', compliance_status: 'blocked' }).subscribe((res) => {
      expect(res.data.length).toBe(1);
      expect(res.data[0].lot_number).toBe('LOT-01');
    });

    const req = httpMock.expectOne((r) => r.url.endsWith('/v1/inventory/lots'));
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('search')).toBe('LOT-01');
    expect(req.request.params.get('compliance_status')).toBe('blocked');
    req.flush({ data: [{ id: '1', lot_number: 'LOT-01', compliance_status: 'blocked', is_quarantined: true, stock_item_id: 's1' }] });
  });

  it('executes 1-click precautionary block with cascade', () => {
    service.blockLot('lot-1', {
      reason: 'Contamination',
      compliance_status: 'blocked',
      cascade_downstream: true,
    }).subscribe((res) => {
      expect(res.compliance_status).toBe('blocked');
    });

    const req = httpMock.expectOne((r) => r.url.endsWith('/v1/inventory/lots/lot-1/block'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      reason: 'Contamination',
      compliance_status: 'blocked',
      cascade_downstream: true,
    });
    req.flush({ id: 'lot-1', compliance_status: 'blocked', is_quarantined: true });
  });

  it('fetches bidirectional genealogy DAG and exports recall CSV/PDF', () => {
    service.getLotGraph('lot-1', 'both').subscribe((graph) => {
      expect(graph.direction).toBe('both');
    });

    const graphReq = httpMock.expectOne((r) => r.url.endsWith('/v1/inventory/lots/lot-1/graph'));
    expect(graphReq.request.params.get('direction')).toBe('both');
    graphReq.flush({ root: { id: 'lot-1' }, direction: 'both', nodes: [], edges: [], summary: { total_nodes: 0 } });

    service.exportLotRecall('lot-1', 'pdf').subscribe((blob) => {
      expect(blob).toBeInstanceOf(Blob);
    });

    const exportReq = httpMock.expectOne((r) => r.url.endsWith('/v1/inventory/lots/lot-1/recall/export'));
    expect(exportReq.request.params.get('format')).toBe('pdf');
    exportReq.flush(new Blob(['pdf'], { type: 'application/pdf' }));
  });
});
