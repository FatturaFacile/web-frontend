import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { TranslateService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DockCertificateModalComponent } from './dock-certificate-modal.component';
import { certificate, translateSpy } from './dock-scheduling.testing';

describe('DockCertificateModalComponent', () => {
  let fixture: ComponentFixture<DockCertificateModalComponent>;

  const body = (selector: string): HTMLElement | null =>
    document.body.querySelector<HTMLElement>(selector);
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const show = async (value = certificate()): Promise<void> => {
    fixture.componentRef.setInput('certificate', value);
    await settle();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DockCertificateModalComponent],
      providers: [{ provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' }, { provide: TranslateService, useValue: translateSpy() }],
    }).compileComponents();
    fixture = TestBed.createComponent(DockCertificateModalComponent);
    await settle();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders nothing while there is no certificate', () => {
    expect(body('[data-test="cert-body"]')).toBeNull();
  });

  it('shows the number, the metrics, the milestones and the integrity hash', async () => {
    await show();

    expect(body('[data-test="cert-body"]')?.textContent).toContain('DWL-2026-0001');
    expect(body('[data-test="cert-body"]')?.textContent).toContain('D.Lgs. 286/2005');
    expect(body('[data-test="cert-body"]')?.textContent).toContain('Trans Alp');
    expect(body('[data-test="cert-milestones"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.MILESTONE.ARRIVED_AT_GATE',
    );
    expect(body('[data-test="cert-milestones"]')?.textContent).toContain('abc123');
    expect(body('[data-test="cert-hash"]')?.textContent).toContain('deadbeef');
  });

  it('classifies the liability and the validity of the hash chain', async () => {
    await show();

    expect(body('[data-test="cert-liability"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.LIABILITY.within_grace_period',
    );
    expect(body('[data-test="cert-chain"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.chain_valid',
    );

    await show(certificate({ chain_valid: false }));

    expect(body('[data-test="cert-chain"]')?.textContent).toContain(
      'DOCK_SCHEDULING.UI.chain_broken',
    );
    expect(body('[data-test="cert-chain"]')?.classList.contains('ant-tag-red')).toBe(true);
  });

  it('emits closed from the close button', async () => {
    await show();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    (body('[data-test="cert-close"]') as HTMLButtonElement).click();

    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('exports the certificate as a JSON file named after its number', async () => {
    await show();
    const create = vi.fn(() => 'blob:cert');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    let downloadName = '';
    const createElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const element = createElement(tag);
      if (tag === 'a') {
        Object.defineProperty(element, 'download', {
          set: (value: string) => {
            downloadName = value;
          },
          get: () => downloadName,
        });
      }
      return element;
    });

    (body('[data-test="cert-export"]') as HTMLButtonElement).click();

    expect(create).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(downloadName).toBe('DWL-2026-0001.json');
    expect(revoke).toHaveBeenCalledWith('blob:cert');
  });

  it('prints the translated certificate from a clean window', async () => {
    await show();
    const popup = {
      document: { write: vi.fn(), close: vi.fn(), title: '' },
      focus: vi.fn(),
      print: vi.fn(),
    };
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);

    (body('[data-test="cert-print"]') as HTMLButtonElement).click();

    expect(window.open).toHaveBeenCalledWith('', '_blank', 'width=900,height=700');
    expect(popup.document.write).toHaveBeenCalledWith(expect.stringContaining('DWL-2026-0001'));
    expect(popup.document.title).toBe('DWL-2026-0001');
    expect(popup.print).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the browser blocks the print window', async () => {
    await show();
    vi.spyOn(window, 'open').mockReturnValue(null);

    expect(() => (body('[data-test="cert-print"]') as HTMLButtonElement).click()).not.toThrow();
  });
});
