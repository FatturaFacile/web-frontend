import { TestRequest } from '@angular/common/http/testing';
import { describe, expect, it } from 'vitest';
import { Refusal, renderEam, type } from './eam-render.testing';
import { EamWorkOrderDrawerComponent } from './eam-work-order-drawer.component';
import { EamWorkOrder } from './eam.models';
import { order } from './eam.testing';

const LOTO_STEPS = [
  { step: 1, text: 'Isolate the energy sources' },
  { step: 2, text: 'Lock and tag the isolator' },
];

/** A stateful stub of the work order endpoints: the state machine answers like the API would. */
function backend(initial: EamWorkOrder, refuseStart = false) {
  let current = initial;

  return (request: TestRequest): unknown => {
    const url = request.request.url;
    const method = request.request.method;

    if (method === 'GET' && url.endsWith('/work-orders/w1')) {
      return current;
    }
    if (url.endsWith('/work-orders/w1/sign-loto')) {
      current = {
        ...current,
        status: 'LotoLocked',
        safety_permit_signed: true,
        loto_checklist_completed: {
          completed_steps: [1, 2],
          signed_at: '2026-03-02T09:00:00Z',
          signed_by: 'J. Doe',
          padlock_reference: 'PAD-7',
          photo_references: ['IMG-1'],
        },
      };
      return current;
    }
    if (url.endsWith('/work-orders/w1/start')) {
      if (refuseStart) {
        return new Refusal('Sign the LOTO permit before starting', 'loto_permit_required');
      }
      current = { ...current, status: 'InProgress', started_at: '2026-03-02T09:30:00Z' };
      return current;
    }
    if (url.endsWith('/work-orders/w1/pending-parts')) {
      current = { ...current, status: 'PendingParts' };
      return current;
    }
    if (url.endsWith('/work-orders/w1/verify-close')) {
      current = { ...current, status: 'VerifiedClosed' };
      return current;
    }
    if (url.endsWith('/work-orders/w1/cancel')) {
      current = { ...current, status: 'Cancelled' };
      return current;
    }
    return [];
  };
}

const lotoOrder = (): EamWorkOrder =>
  order('w1', {
    status: 'Open',
    requires_loto: true,
    safety_permit_signed: false,
    loto_steps: LOTO_STEPS,
  });

const click = (element: HTMLElement | null): void => {
  if (element === null) {
    throw new Error('missing element');
  }
  element.click();
};

describe('EamWorkOrderDrawerComponent', () => {
  it('loads the work order when it opens', async () => {
    const view = await renderEam(EamWorkOrderDrawerComponent, backend(order('w1')), {
      visible: true,
      orderId: 'w1',
    });
    await view.settle();

    expect(view.requests).toContain('GET /api/v1/eam/work-orders/w1');
    expect(view.query('wo-number')?.textContent).toContain('WO-w1');
    expect(view.query('wo-status')).not.toBeNull();
  });

  it('keeps the start blocked until the LOTO permit is signed, then lets it through', async () => {
    const view = await renderEam(EamWorkOrderDrawerComponent, backend(lotoOrder()), {
      visible: true,
      orderId: 'w1',
    });
    await view.settle();

    expect(view.query('wo-loto')).not.toBeNull();
    expect(view.query('loto-required')).not.toBeNull();
    expect((view.query('wo-start') as HTMLButtonElement).disabled).toBe(true);
    expect(view.query('wo-start-blocked')).not.toBeNull();
    expect((view.query('loto-sign') as HTMLButtonElement).disabled).toBe(true);

    // One step of two ticked and no signature: the sign-off is still refused client side.
    click(view.query('loto-step-1'));
    await view.settle(1);
    type(view.query('loto-signature'), 'J. Doe');
    await view.settle(1);

    expect((view.query('loto-sign') as HTMLButtonElement).disabled).toBe(true);

    click(view.query('loto-step-2'));
    type(view.query('loto-padlock'), 'PAD-7');
    type(view.query('loto-photo-input'), 'IMG-1');
    click(view.query('loto-photo-add'));
    await view.settle(1);

    expect((view.query('loto-sign') as HTMLButtonElement).disabled).toBe(false);

    click(view.query('loto-sign'));
    await view.settle();

    expect(view.bodies.get('POST /api/v1/eam/work-orders/w1/sign-loto')?.[0]).toEqual({
      completed_steps: [1, 2],
      padlock_reference: 'PAD-7',
      photo_references: ['IMG-1'],
      signature: 'J. Doe',
    });
    expect(view.query('loto-signed')).not.toBeNull();
    expect(view.query('wo-start-blocked')).toBeNull();
    expect((view.query('wo-start') as HTMLButtonElement).disabled).toBe(false);

    click(view.query('wo-start'));
    await view.settle();

    expect(view.requests).toContain('POST /api/v1/eam/work-orders/w1/start');
    expect(view.query('wo-status')).not.toBeNull();
  });

  it('shows the refusal of the API when the start is rejected', async () => {
    const view = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(order('w1', { status: 'Assigned' }), true),
      { visible: true, orderId: 'w1' },
    );
    await view.settle();

    click(view.query('wo-start'));
    await view.settle();

    expect(view.query('wo-error')?.textContent).toContain('Sign the LOTO permit before starting');
    expect(view.query('wo-error')?.textContent).toContain('loto_permit_required');
  });

  it('does not ask the LOTO sign-off of a work order without lockout', async () => {
    const view = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(order('w1', { status: 'Assigned' })),
      {
        visible: true,
        orderId: 'w1',
      },
    );
    await view.settle();

    expect(view.query('wo-loto')).toBeNull();
    expect((view.query('wo-start') as HTMLButtonElement).disabled).toBe(false);
    expect((view.query('wo-complete') as HTMLButtonElement).disabled).toBe(true);
    expect((view.query('wo-verify-close') as HTMLButtonElement).disabled).toBe(true);
  });

  it('enables the actions of a running work order', async () => {
    const inProgress = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(order('w1', { status: 'InProgress' })),
      {
        visible: true,
        orderId: 'w1',
      },
    );
    await inProgress.settle();

    expect((inProgress.query('wo-start') as HTMLButtonElement).disabled).toBe(true);
    expect((inProgress.query('wo-pending-parts') as HTMLButtonElement).disabled).toBe(false);
    expect((inProgress.query('wo-complete') as HTMLButtonElement).disabled).toBe(false);
    expect(inProgress.query('wo-consume')).not.toBeNull();
    expect((inProgress.query('wo-cancel') as HTMLButtonElement).disabled).toBe(false);
  });

  it('enables only the verify and close of a completed work order', async () => {
    const completed = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(order('w1', { status: 'Completed' })),
      {
        visible: true,
        orderId: 'w1',
      },
    );
    await completed.settle();

    expect((completed.query('wo-verify-close') as HTMLButtonElement).disabled).toBe(false);
    expect((completed.query('wo-complete') as HTMLButtonElement).disabled).toBe(true);
  });

  it('disables every action of a closed work order', async () => {
    const closed = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(order('w1', { status: 'VerifiedClosed' })),
      {
        visible: true,
        orderId: 'w1',
      },
    );
    await closed.settle();

    expect((closed.query('wo-cancel') as HTMLButtonElement).disabled).toBe(true);
    expect((closed.query('wo-verify-close') as HTMLButtonElement).disabled).toBe(true);
    expect(closed.query('wo-consume')).toBeNull();
  });

  it('moves a running work order to pending parts', async () => {
    const view = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(order('w1', { status: 'InProgress' })),
      {
        visible: true,
        orderId: 'w1',
      },
    );
    await view.settle();

    click(view.query('wo-pending-parts'));
    await view.settle();

    expect(view.requests).toContain('POST /api/v1/eam/work-orders/w1/pending-parts');
    expect((view.query('wo-pending-parts') as HTMLButtonElement).disabled).toBe(true);
  });

  it('verifies and closes a completed work order', async () => {
    const view = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(order('w1', { status: 'Completed' })),
      {
        visible: true,
        orderId: 'w1',
      },
    );
    await view.settle();

    click(view.query('wo-verify-close'));
    await view.settle();

    expect(view.requests).toContain('POST /api/v1/eam/work-orders/w1/verify-close');
    expect((view.query('wo-cancel') as HTMLButtonElement).disabled).toBe(true);
  });

  it('cancels with a reason', async () => {
    const view = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(order('w1', { status: 'Open' })),
      {
        visible: true,
        orderId: 'w1',
      },
    );
    await view.settle();

    click(view.query('wo-cancel'));
    await view.settle(1);
    type(view.query('wo-cancel-reason'), 'Duplicate of WO-3');
    click(view.query('wo-cancel-confirm'));
    await view.settle();

    expect(view.bodies.get('POST /api/v1/eam/work-orders/w1/cancel')?.[0]).toEqual({
      reason: 'Duplicate of WO-3',
    });
  });

  it('shows the checklist of the plan as the execution checklist and counts the ticked steps', async () => {
    const view = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(
        order('w1', {
          status: 'InProgress',
          maintenance_type: 'Preventive',
          plan_tasks: [
            { step: 1, description: 'Drain the oil', mandatory: true },
            { step: 2, description: 'Replace the filter', mandatory: false },
          ],
        }),
      ),
      { visible: true, orderId: 'w1' },
    );
    await view.settle();

    expect(view.query('wo-tasks')?.textContent).toContain('Drain the oil');
    expect(view.query('wo-tasks-progress')?.textContent).toContain('0 / 2');

    click(view.query('wo-task-1'));
    await view.settle(1);

    expect(view.query('wo-tasks-progress')?.textContent).toContain('1 / 2');
  });

  it('hides the execution checklist of a work order without plan tasks', async () => {
    const view = await renderEam(EamWorkOrderDrawerComponent, backend(order('w1')), {
      visible: true,
      orderId: 'w1',
    });
    await view.settle();

    expect(view.query('wo-tasks')).toBeNull();
  });

  it('shows the template of the lockout procedure', async () => {
    const view = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(
        order('w1', {
          status: 'Open',
          requires_loto: true,
          loto_steps: LOTO_STEPS,
          loto_template_code: 'LOTO_CH_SUVA',
        }),
      ),
      { visible: true, orderId: 'w1' },
    );
    await view.settle();

    expect(view.query('loto-template-code')?.textContent).toContain('LOTO_CH_SUVA');
  });

  it('needs the failure mode before a breakdown can be completed', async () => {
    const view = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(order('w1', { status: 'InProgress' })),
      {
        visible: true,
        orderId: 'w1',
      },
    );
    await view.settle();

    click(view.query('wo-complete'));
    await view.settle();
    type(view.query('complete-operator-signature'), 'Operator');
    type(view.query('complete-technician-signature'), 'Technician');
    await view.settle(1);
    const hours = view.query('complete-hours')?.querySelector('input');
    type(hours ?? null, '2');
    await view.settle(1);

    // A corrective breakdown with labour hours and both signatures still lacks the failure mode.
    expect((view.query('complete-submit') as HTMLButtonElement).disabled).toBe(true);
    expect(view.query('complete-failure-code-mode')).not.toBeNull();
    expect(view.query('complete-failure-code-mechanism')).not.toBeNull();
    expect(view.query('complete-failure-code-cause')).not.toBeNull();
  });

  it('opens the completion modal with the signatures and the inspection block', async () => {
    const view = await renderEam(
      EamWorkOrderDrawerComponent,
      backend(order('w1', { status: 'InProgress' })),
      {
        visible: true,
        orderId: 'w1',
      },
    );
    await view.settle();

    click(view.query('wo-complete'));
    await view.settle();

    expect(view.query('complete-form')).not.toBeNull();
    expect((view.query('complete-submit') as HTMLButtonElement).disabled).toBe(true);

    type(view.query('complete-operator-signature'), 'Operator');
    type(view.query('complete-technician-signature'), 'Technician');
    await view.settle(1);

    // The labour hours are still missing.
    expect((view.query('complete-submit') as HTMLButtonElement).disabled).toBe(true);
  });
});
