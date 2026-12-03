import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiService } from '@core';
import { icons } from '../../../../icons-provider';
import { PushApprovalCardComponent } from './push-approval-card.component';

describe('PushApprovalCardComponent', () => {
  const listMobileDevices = vi.fn();
  const enablePushApproval = vi.fn();
  const disablePushApproval = vi.fn();

  function create() {
    TestBed.configureTestingModule({
      imports: [PushApprovalCardComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzIcons(icons),
        { provide: NzMessageService, useValue: { success: vi.fn() } },
        { provide: AuthApiService, useValue: { listMobileDevices, enablePushApproval, disablePushApproval } },
      ],
    });
    const fixture = TestBed.createComponent(PushApprovalCardComponent);
    const changed = vi.fn();
    fixture.componentInstance.changed.subscribe(changed);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, changed, el: fixture.nativeElement as HTMLElement };
  }

  beforeEach(() => {
    [listMobileDevices, enablePushApproval, disablePushApproval].forEach((m) => m.mockReset());
  });

  it('says so when no mobile device is registered', () => {
    listMobileDevices.mockReturnValue(of({ success: true, data: [] }));
    const { el } = create();

    expect(el.querySelector('[data-testid="push-no-devices"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="push-enable"]')).toBeNull();
  });

  it('enables the chosen registered device and ignores revoked ones', () => {
    listMobileDevices.mockReturnValue(
      of({
        success: true,
        data: [
          { id: '1', device_id: 'pixel', device_name: 'Pixel', platform: 'android', is_revoked: false, last_active_at: null },
          { id: '2', device_id: 'old', device_name: 'Old', platform: 'ios', is_revoked: true, last_active_at: null },
        ],
      }),
    );
    enablePushApproval.mockReturnValue(of({ success: true, data: { push_enabled: true } }));
    const { component, changed } = create();

    expect(component['candidates']().map((d) => d.device_id)).toEqual(['pixel']);
    component['selected'].set('pixel');
    component['enable']();

    expect(enablePushApproval).toHaveBeenCalledWith('pixel');
    expect(changed).toHaveBeenCalled();
  });

  it('shows the enabled device and turns the factor off', () => {
    listMobileDevices.mockReturnValue(
      of({
        success: true,
        data: [{ id: '1', device_id: 'pixel', device_name: 'Pixel', platform: 'android', is_revoked: false, push_approval_enabled: true, last_active_at: null }],
      }),
    );
    disablePushApproval.mockReturnValue(of({ success: true, data: { push_enabled: false } }));
    const { component, el, changed } = create();

    expect(el.querySelector('[data-testid="push-status-on"]')).not.toBeNull();
    component['disable']();

    expect(disablePushApproval).toHaveBeenCalled();
    expect(changed).toHaveBeenCalled();
  });
});
