import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WebhooksApiService } from '@core';
import { catalog, deliveryDetail, deliveryRecord, endpointRecord, meta } from './webhooks.fixtures';
import { WebhooksStore, webhookErrorMessage } from './webhooks.store';

describe('WebhooksStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof WebhooksStore>;

  beforeEach(() => {
    api = {
      getEndpoints: vi.fn(() => of({ data: [endpointRecord()], meta })),
      getEventCatalog: vi.fn(() => of({ data: catalog() })),
      createEndpoint: vi.fn(() => of({ data: endpointRecord({ secret: 'whsec_created' }) })),
      updateEndpoint: vi.fn(() => of({ data: endpointRecord() })),
      deleteEndpoint: vi.fn(() => of(undefined)),
      rotateEndpointSecret: vi.fn(() => of({ data: endpointRecord({ secret: 'whsec_rotated' }) })),
      enableEndpoint: vi.fn(() => of({ data: endpointRecord() })),
      disableEndpoint: vi.fn(() => of({ data: endpointRecord({ status: 'disabled' }) })),
      testEndpoint: vi.fn(() => of({ data: deliveryRecord() })),
      getDeliveries: vi.fn(() => of({ data: [deliveryRecord()], meta })),
      getDelivery: vi.fn(() => of({ data: deliveryDetail() })),
      redeliver: vi.fn(() => of({ data: deliveryRecord({ status: 'pending' }) })),
    };
    TestBed.configureTestingModule({ providers: [WebhooksStore, { provide: WebhooksApiService, useValue: api }] });
    store = TestBed.inject(WebhooksStore);
  });

  it('loads the endpoints and the event catalogue together', async () => {
    expect(await store.load()).toBe(true);

    expect(store.endpoints()[0].name).toBe('Data warehouse');
    expect(store.catalog()?.events).toHaveLength(3);
  });

  it('keeps the secret returned by creation, once, and reloads the endpoints', async () => {
    await store.save(null, { name: 'ERP', url: 'https://x.test', events: ['invoicing.invoice.posted'] });

    expect(api['createEndpoint']).toHaveBeenCalledWith({ name: 'ERP', url: 'https://x.test', events: ['invoicing.invoice.posted'] });
    expect(store.issued()).toEqual({ endpointName: 'ERP', secret: 'whsec_created' });
    expect(api['getEndpoints']).toHaveBeenCalledTimes(1);

    store.dismissIssued();
    expect(store.issued()).toBeNull();
  });

  it('updates an existing endpoint without issuing a secret', async () => {
    await store.save('e-1', { name: 'ERP', url: 'https://x.test', events: ['a'] });

    expect(api['updateEndpoint']).toHaveBeenCalledWith('e-1', { name: 'ERP', url: 'https://x.test', events: ['a'] });
    expect(store.issued()).toBeNull();
  });

  it('rotates a secret and shows the new one', async () => {
    await store.load();
    await store.rotate(store.endpoints()[0]);

    expect(api['rotateEndpointSecret']).toHaveBeenCalledWith('e-1');
    expect(store.issued()).toEqual({ endpointName: 'Data warehouse', secret: 'whsec_rotated' });
  });

  it('enables, disables, tests and deletes an endpoint', async () => {
    await store.load();
    const endpoint = store.endpoints()[0];

    await store.setEnabled(endpoint, false);
    await store.setEnabled(endpoint, true);
    await store.test(endpoint);
    await store.remove(endpoint);

    expect(api['disableEndpoint']).toHaveBeenCalledWith('e-1');
    expect(api['enableEndpoint']).toHaveBeenCalledWith('e-1');
    expect(api['testEndpoint']).toHaveBeenCalledWith('e-1');
    expect(api['deleteEndpoint']).toHaveBeenCalledWith('e-1');
  });

  it('filters the delivery log from the first page and pages through it', async () => {
    await store.loadDeliveries();
    expect(store.deliveries()).toHaveLength(1);

    await store.setDeliveryFilter({ status: 'dead' });
    expect(api['getDeliveries']).toHaveBeenLastCalledWith({ per_page: 20, page: 1, status: 'dead' });

    await store.setDeliveriesPage(2);
    expect(api['getDeliveries']).toHaveBeenLastCalledWith({ per_page: 20, page: 2, status: 'dead' });
  });

  it('opens a delivery once: the JSON sent and the attempt log are fetched a single time', async () => {
    await store.openDelivery('d-1');
    await store.openDelivery('d-1');

    expect(api['getDelivery']).toHaveBeenCalledTimes(1);
    expect(store.details()['d-1'].payload['type']).toBe('invoicing.invoice.posted');
    expect(store.details()['d-1'].attempt_log[0].response_code).toBe(500);
  });

  it('redelivers a delivery, drops its stale detail and refreshes the log', async () => {
    await store.loadDeliveries();
    await store.openDelivery('d-1');

    expect(await store.redeliver('d-1')).toBe(true);

    expect(api['redeliver']).toHaveBeenCalledWith('d-1');
    expect(store.details()['d-1']).toBeUndefined();
    expect(api['getDeliveries']).toHaveBeenCalledTimes(2);
  });

  it('reports the API message, or a translation key when it sent none', async () => {
    api['redeliver'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Invalid', errors: { endpoint: ['The endpoint is disabled.'] } } })),
    );
    expect(await store.redeliver('d-1')).toBe(false);
    expect(store.error()).toBe('The endpoint is disabled.');

    api['getEndpoints'].mockReturnValueOnce(throwError(() => new Error('network')));
    expect(await store.load()).toBe(false);
    expect(store.error()).toBe('WEBHOOKS.UI.LOAD_ERROR');
    expect(webhookErrorMessage(new Error('x'))).toBeNull();
  });
});
