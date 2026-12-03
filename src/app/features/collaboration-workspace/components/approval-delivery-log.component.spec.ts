import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { TranslateService } from '@core';
import { icons } from '../../../icons-provider';
import { delivery } from '../collaboration-workspace.fixtures';
import { CollaborationIntegrationService } from '../data-access/collaboration-integration.service';
import { ApprovalDeliveryLogComponent } from './approval-delivery-log.component';

const apiSpy = { getDeliveries: vi.fn() };
const messageSpy = { success: vi.fn(), error: vi.fn() };
const translateSpy = {
  translate: vi.fn().mockImplementation((key: string) => key),
  instant: vi.fn().mockImplementation((key: string) => key),
};

const meta = (total: number) => ({ current_page: 1, last_page: 1, per_page: 25, total });

describe('ApprovalDeliveryLogComponent', () => {
  let fixture: ComponentFixture<ApprovalDeliveryLogComponent>;
  let component: ApprovalDeliveryLogComponent;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const call = (name: string, ...args: unknown[]): void => (component as unknown as Record<string, (...a: unknown[]) => void>)[name](...args);

  beforeEach(async () => {
    vi.clearAllMocks();
    apiSpy.getDeliveries.mockReturnValue(
      of({
        data: [
          delivery(),
          delivery({ id: 'del-2', card_state: 'approved_in_chat', actioned_at: '2026-12-03T10:00:00Z', action_comment: 'ok', recipient_name: 'Luca Bianchi', platform_type: 'microsoft_teams_entra_graph' }),
          delivery({ id: 'del-3', card_state: 'rejected_in_chat', actioned_at: '2026-12-03T11:00:00Z' }),
          delivery({ id: 'del-4', card_state: 'expired' }),
        ],
        meta: meta(4),
      }),
    );

    await TestBed.configureTestingModule({
      imports: [ApprovalDeliveryLogComponent],
      providers: [
        { provide: CollaborationIntegrationService, useValue: apiSpy },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ApprovalDeliveryLogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the first page of the log when it opens', () => {
    expect(apiSpy.getDeliveries).toHaveBeenCalledWith({ page: 1, per_page: 25 });
  });

  it('renders one row per card with recipient, platform and the tag of its state', () => {
    const rows = root().querySelectorAll('[data-testid="log-row"]');
    const tags = Array.from(root().querySelectorAll('[data-testid="log-state-tag"]')).map((tag) => tag.textContent?.trim());

    expect(rows).toHaveLength(4);
    expect(root().textContent).toContain('Anna Rossi');
    expect(root().textContent).toContain('Luca Bianchi');
    expect(tags).toEqual([
      'COLLAB_WS_UI.CARD_STATE.PENDING_ACTION',
      'COLLAB_WS_UI.CARD_STATE.APPROVED_IN_CHAT',
      'COLLAB_WS_UI.CARD_STATE.REJECTED_IN_CHAT',
      'COLLAB_WS_UI.CARD_STATE.EXPIRED',
    ]);
  });

  it('shows the comment the approver left in the chat', () => {
    expect(root().textContent).toContain('ok');
  });

  it('filters by platform and restarts at the first page', () => {
    call('setPlatform', 'slack_app');

    expect(apiSpy.getDeliveries).toHaveBeenLastCalledWith({ page: 1, per_page: 25, platform_type: 'slack_app' });
  });

  it('filters by card state together with the platform', () => {
    call('setPlatform', 'microsoft_teams_entra_graph');
    call('setState', 'approved_in_chat');

    expect(apiSpy.getDeliveries).toHaveBeenLastCalledWith({ page: 1, per_page: 25, platform_type: 'microsoft_teams_entra_graph', card_state: 'approved_in_chat' });
  });

  it('clears a filter and goes to another page', () => {
    call('setState', 'expired');
    call('setState', null);
    call('goTo', 3);

    expect(apiSpy.getDeliveries).toHaveBeenLastCalledWith({ page: 3, per_page: 25 });
  });

  it('reports an error of the API', () => {
    apiSpy.getDeliveries.mockReturnValue(throwError(() => new Error('down')));

    component.reload();

    expect(messageSpy.error).toHaveBeenCalled();
  });
});
