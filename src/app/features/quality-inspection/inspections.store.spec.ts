import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QualityInspectionApiService } from '@core';
import { InspectionsStore } from './inspections.store';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

describe('InspectionsStore', () => {
  const api = {
    listInspections: vi.fn(),
    getInspection: vi.fn(),
    triggerInspections: vi.fn(),
    recordMeasurements: vi.fn(),
    attachEvidence: vi.fn(),
    concedeInspection: vi.fn(),
    cancelInspection: vi.fn(),
    listCertificates: vi.fn(),
    generateCertificate: vi.fn(),
    downloadCertificate: vi.fn(),
    getReleaseCheck: vi.fn(),
  };
  let store: InstanceType<typeof InspectionsStore>;

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.listInspections.mockReturnValue(envelope([{ id: 'i1' }]));
    api.listCertificates.mockReturnValue(envelope([{ id: 'c1' }]));
    TestBed.configureTestingModule({
      providers: [InspectionsStore, { provide: QualityInspectionApiService, useValue: api }],
    });
    store = TestBed.inject(InspectionsStore);
  });

  it('loads the queue of a stage and remembers the filters', async () => {
    await store.load({ stage: 'inbound_goods_receipt', status: 'pending' });

    expect(api.listInspections).toHaveBeenLastCalledWith({
      stage: 'inbound_goods_receipt',
      status: 'pending',
    });
    expect(store.inspections()).toHaveLength(1);
    expect(store.filters()).toEqual({ stage: 'inbound_goods_receipt', status: 'pending' });
  });

  it('opens an inspection with its certificates and the release check of its source document', async () => {
    api.getInspection.mockReturnValue(
      envelope({
        id: 'i1',
        source_type: 'goods_receipt',
        source_id: 'g1',
        parameters: [],
        measurements: [],
      }),
    );
    api.getReleaseCheck.mockReturnValue(
      envelope({ releasable: false, blocking: [{ id: 'i1', number: 'QI-1' }] }),
    );

    await store.open('i1');

    expect(store.current()?.id).toBe('i1');
    expect(store.certificates()).toHaveLength(1);
    expect(api.getReleaseCheck).toHaveBeenCalledWith('goods_receipt', 'g1');
    expect(store.releaseCheck()?.releasable).toBe(false);
  });

  it('does not ask for a release check when the inspection has no source document', async () => {
    api.getInspection.mockReturnValue(envelope({ id: 'i2', source_type: null, source_id: null }));

    await store.open('i2');

    expect(api.getReleaseCheck).not.toHaveBeenCalled();
    expect(store.releaseCheck()).toBeNull();
  });

  it('records the measurements, completes the inspection and keeps the answer as the current one', async () => {
    api.recordMeasurements.mockReturnValue(
      envelope({ id: 'i1', status: 'completed', result: 'fail', blocks_release: true }),
    );
    const measurements = [{ parameter_id: 'p', sample_index: 1, measured_value: 12 }];

    const outcome = await store.saveMeasurements('i1', measurements, true);

    expect(outcome.ok).toBe(true);
    expect(api.recordMeasurements).toHaveBeenCalledWith('i1', { measurements, complete: true });
    expect(store.current()?.result).toBe('fail');
    expect(store.saving()).toBe(false);
  });

  it('refuses a concession without notes with the key of the API', async () => {
    api.concedeInspection.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              code: 'concession_notes_required',
              error_key: 'QI.ERR.concession_notes_required',
            },
          }),
      ),
    );

    const outcome = await store.concede('i1', '');

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('QI.ERR.concession_notes_required');
  });

  it('concedes and cancels through the API', async () => {
    api.concedeInspection.mockReturnValue(envelope({ id: 'i1', blocks_release: false }));
    api.cancelInspection.mockReturnValue(envelope({ id: 'i1', status: 'cancelled' }));

    await store.concede('i1', 'Customer agreed');
    expect(api.concedeInspection).toHaveBeenCalledWith('i1', 'Customer agreed');
    expect(store.current()?.blocks_release).toBe(false);

    await store.cancel('i1');
    expect(store.current()?.status).toBe('cancelled');
  });

  it('uploads the evidence of a file parameter', async () => {
    api.attachEvidence.mockReturnValue(envelope({ id: 'i1' }));
    const file = new File(['x'], 'photo.png');

    const outcome = await store.uploadEvidence('i1', { parameter_id: 'p', sample_index: 1, file });

    expect(outcome.ok).toBe(true);
    expect(api.attachEvidence).toHaveBeenCalledWith('i1', {
      parameter_id: 'p',
      sample_index: 1,
      file,
    });
  });

  it('triggers inspections and answers the ones that were opened', async () => {
    api.triggerInspections.mockReturnValue(envelope([{ id: 'i9' }]));

    const outcome = await store.trigger({ trigger_stage: 'pre_shipment', quantity: 10 });

    expect(outcome.ok).toBe(true);
    expect(outcome.created).toHaveLength(1);
    expect(api.listInspections).toHaveBeenCalledTimes(1);
  });

  it('generates a certificate and reloads the list of the inspection', async () => {
    api.generateCertificate.mockReturnValue(envelope({ id: 'c2' }));

    const outcome = await store.generateCertificate('i1', {
      certificate_type: '3.1',
      locale: 'it',
    });

    expect(outcome.ok).toBe(true);
    expect(api.generateCertificate).toHaveBeenCalledWith('i1', {
      certificate_type: '3.1',
      locale: 'it',
    });
    expect(api.listCertificates).toHaveBeenCalledWith('i1');
  });

  it('hands back the PDF of a certificate, null when the download fails', async () => {
    const pdf = new Blob(['pdf']);
    api.downloadCertificate.mockReturnValue(of(pdf));
    expect(await store.downloadCertificate('c1')).toBe(pdf);

    api.downloadCertificate.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404 })),
    );
    expect(await store.downloadCertificate('c1')).toBeNull();
    expect(store.error()).toBe('QI.M.error_generic');
  });
});
