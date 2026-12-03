import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { OptOutSubjectType } from './ai-governance.models';
import { AiOptOutToggleComponent } from './ai-opt-out-toggle.component';
import { baseProviders, byId, ok, optOutFixture, settle } from './ai-governance.testing';

@Component({
  imports: [AiOptOutToggleComponent],
  template: `<ff-ai-opt-out-toggle [subjectType]="type()" [subjectId]="id()" />`,
})
class HostComponent {
  readonly type = signal<OptOutSubjectType | 'self'>('customer');
  readonly id = signal<string | null>('c-1');
}

describe('AiOptOutToggleComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  const message = { success: vi.fn(), error: vi.fn() };

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(HostComponent);
    await settle(fixture);
  }

  async function click(): Promise<void> {
    (byId(fixture, 'ai-opt-out-switch') as HTMLElement).querySelector('button')?.click();
    await settle(fixture);
  }

  beforeEach(() => {
    api = {
      optOutStatus: vi.fn(() => ok({ opted_out: false, opt_out: null })),
      createOptOut: vi.fn(() => ok(optOutFixture())),
      revokeOptOut: vi.fn(() => ok(optOutFixture({ is_active: false }))),
      selfOptOut: vi.fn(() => ok({ opted_out: false, opt_out: null })),
      setSelfOptOut: vi.fn((optedOut: boolean) =>
        ok({
          opted_out: optedOut,
          opt_out: optedOut ? optOutFixture({ subject_type: 'user' }) : null,
        }),
      ),
    };
    TestBed.configureTestingModule({
      providers: baseProviders([
        { provide: AiGovernanceApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
      ]) as never,
    });
  });

  afterEach(() => {
    fixture?.nativeElement.remove();
    vi.restoreAllMocks();
  });

  it('reads the state of a customer and shows that AI processing is allowed', async () => {
    await create();

    expect(api['optOutStatus']).toHaveBeenCalledWith('customer', 'c-1');
    expect(byId(fixture, 'ai-opt-out-state')?.textContent).toContain('AI_GOV.TOGGLE_OFF');
  });

  it('opts a customer out with one click and shows it', async () => {
    await create();
    await click();

    expect(api['createOptOut']).toHaveBeenCalledWith('customer', 'c-1', null);
    expect(byId(fixture, 'ai-opt-out-state')?.textContent).toContain('AI_GOV.TOGGLE_ON');
  });

  it('revokes the opt-out of a customer that objected before', async () => {
    api['optOutStatus'].mockReturnValue(ok({ opted_out: true, opt_out: optOutFixture() }));
    await create();

    expect(byId(fixture, 'ai-opt-out-state')?.textContent).toContain('AI_GOV.TOGGLE_ON');

    await click();

    expect(api['revokeOptOut']).toHaveBeenCalledWith('oo-1');
    expect(byId(fixture, 'ai-opt-out-state')?.textContent).toContain('AI_GOV.TOGGLE_OFF');
  });

  it('toggles the own preference of the signed-in user without an id', async () => {
    await create();
    fixture.componentInstance.type.set('self');
    fixture.componentInstance.id.set(null);
    await settle(fixture);

    expect(api['selfOptOut']).toHaveBeenCalled();

    await click();

    expect(api['setSelfOptOut']).toHaveBeenCalledWith(true);
    expect(byId(fixture, 'ai-opt-out-state')?.textContent).toContain('AI_GOV.TOGGLE_ON');
  });

  it('does nothing until the subject has an id', async () => {
    await create();
    api['optOutStatus'].mockClear();
    fixture.componentInstance.id.set(null);
    await settle(fixture);

    expect(api['optOutStatus']).not.toHaveBeenCalled();
    expect(byId(fixture, 'ai-opt-out-state')).toBeNull();
  });

  it('tells the user when the preference cannot be updated and keeps the old state', async () => {
    api['createOptOut'].mockReturnValue(throwError(() => new Error('403')));
    await create();
    await click();

    expect(message.error).toHaveBeenCalled();
    expect(byId(fixture, 'ai-opt-out-state')?.textContent).toContain('AI_GOV.TOGGLE_OFF');
  });
});
