import { describe, expect, it } from 'vitest';
import { EamBreakdownModalComponent } from './eam-breakdown-modal.component';
import { Refusal, renderEam, type } from './eam-render.testing';
import { asset, order } from './eam.testing';

const answerWith =
  (overrides: Record<string, unknown> = {}) =>
  (request: { request: { url: string; method: string } }): unknown => {
    const url = request.request.url;
    if (url.includes('/assets/by-qr/')) {
      return overrides['byQr'] ?? asset('a1', { asset_code: 'PR-1', name: 'Press' });
    }
    if (url.endsWith('/work-orders/breakdown')) {
      return (
        overrides['breakdown'] ??
        order('w9', {
          work_order_number: 'WO-9',
          status: 'Open',
          machine_stopped_at: new Date(Date.now() - 65_000).toISOString(),
        })
      );
    }
    return [];
  };

describe('EamBreakdownModalComponent', () => {
  it('resolves the scanned QR tag, reports the breakdown and starts the downtime clock', async () => {
    const view = await renderEam(EamBreakdownModalComponent, answerWith(), { visible: true });
    await view.settle();

    expect(view.query('breakdown-form')).not.toBeNull();
    expect((view.query('breakdown-submit') as HTMLButtonElement).disabled).toBe(true);

    type(view.query('breakdown-qr'), ' EAM:PR-1\n');
    (view.query('breakdown-resolve') as HTMLButtonElement).click();
    await view.settle();

    expect(view.requests).toContain('GET /api/v1/eam/assets/by-qr/EAM%3APR-1');
    expect(view.query('breakdown-asset-resolved')?.textContent).toContain('PR-1');

    type(view.query('breakdown-description'), 'Hydraulic leak on the press');
    await view.settle(1);

    expect((view.query('breakdown-submit') as HTMLButtonElement).disabled).toBe(false);

    (view.query('breakdown-submit') as HTMLButtonElement).click();
    await view.settle();

    const body = view.bodies.get('POST /api/v1/eam/work-orders/breakdown')?.[0];

    expect(body).toMatchObject({
      asset_id: 'a1',
      failure_description: 'Hydraulic leak on the press',
      priority: 'CriticalLineStop',
    });
    expect(view.query('breakdown-result')?.textContent).toContain('EAM.UI.breakdown_reported');
    expect(
      view.query('breakdown-result')?.querySelector('[data-test="downtime-timer"]')?.textContent,
    ).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it('lets the API resolve a tag that was typed but not looked up', async () => {
    const view = await renderEam(EamBreakdownModalComponent, answerWith(), { visible: true });
    await view.settle();

    type(view.query('breakdown-qr'), 'EAM:LATHE-2');
    type(view.query('breakdown-description'), 'Spindle noise');
    await view.settle(1);
    (view.query('breakdown-submit') as HTMLButtonElement).click();
    await view.settle();

    expect(view.bodies.get('POST /api/v1/eam/work-orders/breakdown')?.[0]).toMatchObject({
      asset_tag_qr: 'EAM:LATHE-2',
      failure_description: 'Spindle noise',
    });
  });

  it('shows the localised refusal when the tag is unknown', async () => {
    const view = await renderEam(
      EamBreakdownModalComponent,
      answerWith({ byQr: new Refusal('Unknown asset tag', 'asset_not_found', 404) }),
      { visible: true },
    );
    await view.settle();

    type(view.query('breakdown-qr'), 'EAM:NOPE');
    (view.query('breakdown-resolve') as HTMLButtonElement).click();
    await view.settle();

    expect(view.query('breakdown-error')?.textContent).toContain('Unknown asset tag');
    expect(view.query('breakdown-asset-resolved')).toBeNull();
  });

  it('shows the refusal of the report and keeps the form open', async () => {
    const view = await renderEam(
      EamBreakdownModalComponent,
      answerWith({ breakdown: new Refusal('Asset is decommissioned', 'asset_decommissioned') }),
      { visible: true },
    );
    await view.settle();

    type(view.query('breakdown-qr'), 'EAM:OLD');
    type(view.query('breakdown-description'), 'Anything');
    await view.settle(1);
    (view.query('breakdown-submit') as HTMLButtonElement).click();
    await view.settle();

    expect(view.query('breakdown-error')?.textContent).toContain('Asset is decommissioned');
    expect(view.query('breakdown-result')).toBeNull();
    expect(view.query('breakdown-form')).not.toBeNull();
  });

  it('offers the work order that is already open when a second breakdown is refused', async () => {
    const view = await renderEam(
      EamBreakdownModalComponent,
      (request) =>
        request.request.url.endsWith('/work-orders/breakdown')
          ? new Refusal(
              'A breakdown is already open on this asset',
              'breakdown_already_open',
              409,
              {
                work_order_id: 'w3',
              },
            )
          : [],
      { visible: true, assetId: 'a1' },
    );
    await view.settle();
    type(view.query('breakdown-description'), 'Second stop');
    await view.settle(1);
    (view.query('breakdown-submit') as HTMLButtonElement).click();
    await view.settle();

    expect(view.query('breakdown-error')?.textContent).toContain('A breakdown is already open');
    expect(view.query('breakdown-open-existing')).not.toBeNull();
  });

  it('preselects the asset of the detail panel', async () => {
    const view = await renderEam(EamBreakdownModalComponent, answerWith(), {
      visible: true,
      assetId: 'a7',
    });
    await view.settle();
    type(view.query('breakdown-description'), 'Overheating');
    await view.settle(1);
    (view.query('breakdown-submit') as HTMLButtonElement).click();
    await view.settle();

    expect(view.bodies.get('POST /api/v1/eam/work-orders/breakdown')?.[0]).toMatchObject({
      asset_id: 'a7',
    });
  });
});
