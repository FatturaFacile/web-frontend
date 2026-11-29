import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NotaryApiService } from './notary-api.service';

describe('NotaryApiService', () => {
  let service: NotaryApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/notary`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [NotaryApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(NotaryApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDictionary', 'GET', 'dictionary', () => service.getDictionary()],
    ['getDashboard', 'GET', 'dashboard', () => service.getDashboard()],
    [
      'quote',
      'POST',
      'simulator/quote',
      () => service.quote({ jurisdiction: 'IT', category: 'mortgage_deed', price: 0 } as never),
    ],
    ['listDossiers', 'GET', 'dossiers', () => service.listDossiers({ q: 'rossi' } as never)],
    ['getDossier', 'GET', 'dossiers/d1', () => service.getDossier('d1')],
    ['createDossier', 'POST', 'dossiers', () => service.saveDossier({ notes: 'x' })],
    ['updateDossier', 'PUT', 'dossiers/d1', () => service.saveDossier({ notes: 'x' }, 'd1')],
    ['saveParties', 'PUT', 'dossiers/d1/parties', () => service.saveParties('d1', [])],
    ['saveAssets', 'PUT', 'dossiers/d1/assets', () => service.saveAssets('d1', [])],
    ['saveChecklist', 'PUT', 'dossiers/d1/checklist', () => service.saveChecklist('d1', [])],
    ['saveAml', 'PUT', 'dossiers/d1/aml', () => service.saveAml('d1', {} as never)],
    ['transition', 'POST', 'dossiers/d1/transition', () => service.transition('d1', 'archived')],
    ['stipulate', 'POST', 'dossiers/d1/stipulate', () => service.stipulate('d1')],
    ['generateMui', 'POST', 'dossiers/d1/mui', () => service.generateMui('d1')],
    ['transmitMui', 'POST', 'mui/m1/transmit', () => service.transmitMui('m1')],
    ['registerMui', 'POST', 'mui/m1/register', () => service.registerMui('m1', {} as never)],
    ['transcribeMui', 'POST', 'mui/m1/transcribe', () => service.transcribeMui('m1', {} as never)],
    ['rejectMui', 'POST', 'mui/m1/reject', () => service.rejectMui('m1', 'wrong cadastral data')],
    ['voltura', 'POST', 'mui/m1/voltura', () => service.voltura('m1', 'V-1')],
    ['createQuote', 'POST', 'dossiers/d1/billing/quote', () => service.createQuote('d1')],
    ['createInvoice', 'POST', 'dossiers/d1/billing/invoice', () => service.createInvoice('d1')],
    ['listRepertory', 'GET', 'repertory', () => service.listRepertory({ year: 2028 } as never)],
    ['listArchiveReturns', 'GET', 'archive-returns', () => service.listArchiveReturns(2028)],
    [
      'generateArchiveReturn',
      'POST',
      'archive-returns',
      () => service.generateArchiveReturn({ year: 2028, month: 3 } as never),
    ],
    ['getReconciliation', 'GET', 'ledger/reconciliation', () => service.getReconciliation()],
    ['listMovements', 'GET', 'ledger/movements', () => service.listMovements({ bucket: 'fees' })],
    ['listEscrows', 'GET', 'ledger/escrows', () => service.listEscrows('held')],
    ['registerPayment', 'POST', 'ledger/payments', () => service.registerPayment({} as never)],
    ['matchMuiDebit', 'POST', 'ledger/mui-debits', () => service.matchMuiDebit({} as never)],
    [
      'releaseEscrow',
      'POST',
      'ledger/escrows/e1/release',
      () => service.releaseEscrow('e1', {} as never),
    ],
    ['accrueInterest', 'POST', 'ledger/interest', () => service.accrueInterest({} as never)],
    ['remitInterest', 'POST', 'ledger/interest/remit', () => service.remitInterest({} as never)],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne(
      (req) => req.method === method && req.url === `${base}/${path}`,
    );
    request.flush({ success: true, data: null });
  });

  it('sends the filters as query parameters and drops the empty ones', () => {
    service.listDossiers({ q: 'rossi', status: undefined } as never).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/dossiers`);
    expect(request.request.params.get('q')).toBe('rossi');
    expect(request.request.params.has('status')).toBe(false);
    request.flush({ success: true, data: [] });
  });

  it('sends the parties, the assets and the checklist in the documented shape', () => {
    service.saveParties('d1', []).subscribe();
    const parties = httpTesting.expectOne(`${base}/dossiers/d1/parties`);
    expect(parties.request.body).toEqual({ parties: [] });
    parties.flush({});

    service.saveAssets('d1', []).subscribe();
    const assets = httpTesting.expectOne(`${base}/dossiers/d1/assets`);
    expect(assets.request.body).toEqual({ assets: [] });
    assets.flush({});

    service.saveChecklist('d1', []).subscribe();
    const checklist = httpTesting.expectOne(`${base}/dossiers/d1/checklist`);
    expect(checklist.request.body).toEqual({ items: [] });
    checklist.flush({});
  });

  it('sends the status of a transition and the reason of a rejection', () => {
    service.transition('d1', 'due_diligence').subscribe();
    const transition = httpTesting.expectOne(`${base}/dossiers/d1/transition`);
    expect(transition.request.body).toEqual({ status: 'due_diligence' });
    transition.flush({});

    service.rejectMui('m1', 'mismatch').subscribe();
    const reject = httpTesting.expectOne(`${base}/mui/m1/reject`);
    expect(reject.request.body).toEqual({ reason: 'mismatch' });
    reject.flush({});
  });

  it('reads the MUI XML as text and the archive return as a blob', () => {
    service.getMuiXml('m1').subscribe();
    const xml = httpTesting.expectOne(`${base}/mui/m1/xml`);
    expect(xml.request.responseType).toBe('text');
    xml.flush('<mui/>');

    service.exportArchiveReturn('a1').subscribe();
    const archive = httpTesting.expectOne(`${base}/archive-returns/a1/export`);
    expect(archive.request.responseType).toBe('blob');
    archive.flush(new Blob(['x']));
  });
});
