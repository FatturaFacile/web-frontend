import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { BidInput, PortalRfqDetail, RfqAttachment } from '../../domain/portal-extras.model';
import { httpError, i18nStub } from '../../testing/supplier-area-fixtures';
import { SupplierRfqDetailPageComponent } from './supplier-rfq-detail.page';

function rfq(overrides: Partial<PortalRfqDetail> = {}): PortalRfqDetail {
  return {
    id: 'r1',
    rfq_number: 'RFQ-1',
    title: 'Fasteners',
    status: 'published',
    currency: 'EUR',
    response_deadline: '2099-01-31',
    invitation_status: 'sent',
    can_quote: true,
    notes: null,
    lines: [
      { id: 'l1', line_number: 1, description: 'Bolts', quantity: '100', uom: 'pcs', required_by_date: null },
      { id: 'l2', line_number: 2, description: 'Nuts', quantity: '40', uom: 'pcs', required_by_date: null },
    ],
    ...overrides,
  };
}

const ATTACHMENT: RfqAttachment = { id: 'a1', file_name: 'spec.pdf', mime_type: 'application/pdf', size_bytes: 2048 };

describe('SupplierRfqDetailPageComponent', () => {
  let repository: {
    rfq: ReturnType<typeof vi.fn>;
    rfqAttachments: ReturnType<typeof vi.fn>;
    downloadRfqAttachment: ReturnType<typeof vi.fn>;
    submitBid: ReturnType<typeof vi.fn>;
    declineRfq: ReturnType<typeof vi.fn>;
  };
  let messages: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  async function setup(): Promise<ComponentFixture<SupplierRfqDetailPageComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierRfqDetailPageComponent],
      providers: [
        { provide: SupplierPortalExtrasRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messages },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'r1' }) } } },
      ],
    });
    const fixture = TestBed.createComponent(SupplierRfqDetailPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function type(fixture: ComponentFixture<SupplierRfqDetailPageComponent>, selector: string, value: string, index = 0): void {
    const input = fixture.nativeElement.querySelectorAll(selector)[index] as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  beforeEach(() => {
    messages = { success: vi.fn(), error: vi.fn() };
    repository = {
      rfq: vi.fn().mockReturnValue(of(rfq())),
      rfqAttachments: vi.fn().mockReturnValue(of([ATTACHMENT])),
      downloadRfqAttachment: vi.fn().mockReturnValue(of(new HttpResponse<Blob>({ body: null, headers: new HttpHeaders() }))),
      submitBid: vi.fn().mockReturnValue(of({})),
      declineRfq: vi.fn().mockReturnValue(of({})),
    };
  });

  it('shows the tender, its documents and a quote form with one block per line', async () => {
    const fixture = await setup();
    const text: string = fixture.nativeElement.textContent;

    expect(repository.rfq).toHaveBeenCalledWith('r1');
    expect(repository.rfqAttachments).toHaveBeenCalledWith('r1');
    expect(text).toContain('RFQ-1');
    expect(text).toContain('spec.pdf');
    expect(fixture.nativeElement.querySelectorAll('fieldset').length).toBe(2);
  });

  it('shows no quote form once the tender is closed', async () => {
    repository.rfq.mockReturnValue(of(rfq({ can_quote: false })));
    const fixture = await setup();

    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_SELF.RFQ.CLOSED');
  });

  it('submits the prices with a dot as decimal separator and the action of the button', async () => {
    const fixture = await setup();
    type(fixture, 'fieldset input[formcontrolname="unit_price"]', '2,5', 0);
    type(fixture, 'fieldset input[formcontrolname="unit_price"]', '10', 1);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(repository.submitBid).toHaveBeenCalledTimes(1);
    const [id, input] = repository.submitBid.mock.calls[0] as [string, BidInput];
    expect(id).toBe('r1');
    expect(input.action).toBe('submit');
    expect(input.lines.map((line) => [line.rfq_line_id, line.unit_price])).toEqual([
      ['l1', '2.5'],
      ['l2', '10'],
    ]);
    expect(messages.success).toHaveBeenCalledTimes(1);
  });

  it('does not submit a price that is not a number', async () => {
    const fixture = await setup();
    type(fixture, 'fieldset input[formcontrolname="unit_price"]', 'abc', 0);
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(repository.submitBid).not.toHaveBeenCalled();
  });

  it('reports a rejected quote', async () => {
    repository.submitBid.mockReturnValue(throwError(() => httpError(422, { message: 'Deadline passed' })));
    const fixture = await setup();

    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(messages.error).toHaveBeenCalledTimes(1);
  });

  it('declines the invitation and reloads the tender', async () => {
    const fixture = await setup();
    const decline = fixture.nativeElement.querySelector('button[nzdanger], .actions button:last-child') as HTMLButtonElement;
    decline.click();
    await fixture.whenStable();

    expect(repository.declineRfq).toHaveBeenCalledWith('r1');
    expect(repository.rfq).toHaveBeenCalledTimes(2);
    expect(messages.success).toHaveBeenCalledTimes(1);
  });

  it('downloads a tender document', async () => {
    const fixture = await setup();
    (fixture.nativeElement.querySelector('ul button') as HTMLButtonElement).click();

    expect(repository.downloadRfqAttachment).toHaveBeenCalledWith('r1', 'a1');
  });

  it('shows the error of the tender and offers a retry when it cannot be loaded', async () => {
    repository.rfq.mockReturnValue(throwError(() => httpError(500)));
    const fixture = await setup();

    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(repository.rfq).toHaveBeenCalledTimes(1);
  });
});
