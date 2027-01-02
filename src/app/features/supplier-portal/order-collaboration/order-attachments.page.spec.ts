import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@core';
import { OrderAttachment, OrderAttachmentsApiService } from '../../../data-access/supplier-portal/order-attachments-api.service';
import { OrderAttachmentsPageComponent } from './order-attachments.page';

const ATTACHMENT: OrderAttachment = {
  id: 's-1',
  purchase_order_id: 'po-1',
  purchase_order_line_id: null,
  kind: 'drawing',
  title: 'Rev A',
  file_name: 'part.pdf',
  size: 10,
  shared_at: '2027-01-02T08:00:00Z',
};

describe('OrderAttachmentsPageComponent reclassify', () => {
  const api = { orders: vi.fn(), list: vi.fn(), upload: vi.fn(), remove: vi.fn(), share: vi.fn() };
  const message = { error: vi.fn() };

  function setup() {
    TestBed.configureTestingModule({
      imports: [OrderAttachmentsPageComponent],
      providers: [
        { provide: OrderAttachmentsApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: TranslateService, useValue: { instant: (key: string) => key, translate: (key: string) => key } },
      ],
    });
    TestBed.overrideComponent(OrderAttachmentsPageComponent, { set: { template: '', imports: [] } });
    return TestBed.createComponent(OrderAttachmentsPageComponent).componentInstance;
  }

  beforeEach(() => {
    api.orders.mockReturnValue(of([]));
    api.list.mockReturnValue(of([ATTACHMENT]));
    api.share.mockReset().mockReturnValue(of(ATTACHMENT));
    message.error.mockReset();
  });

  it('applies the chosen kind, keeping the name of the file', () => {
    const page = setup();
    page.select('po-1');
    page.kind = 'certificate';

    page.reclassify(ATTACHMENT);

    expect(api.share).toHaveBeenCalledWith('po-1', ATTACHMENT, 'certificate', 'Rev A');
  });

  it('does nothing without an order and reports a failure', () => {
    const page = setup();
    page.reclassify(ATTACHMENT);
    expect(api.share).not.toHaveBeenCalled();

    api.share.mockReturnValue(throwError(() => new Error('refused')));
    page.select('po-1');
    page.reclassify(ATTACHMENT);
    expect(message.error).toHaveBeenCalled();
  });
});
