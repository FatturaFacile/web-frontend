import { TestBed } from '@angular/core/testing';
import { ComponentRef } from '@angular/core';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { describe, expect, it } from 'vitest';
import { icons } from '../../../../icons-provider';
import { buildRecoveryCodesText, escapeHtml, RecoveryCodesPanelComponent } from './recovery-codes-panel.component';

describe('recovery codes helpers', () => {
  it('builds a text file with the title and one code per line', () => {
    expect(buildRecoveryCodesText('Codes', ['aaaa-bbbb', 'cccc-dddd'])).toBe('Codes\n\naaaa-bbbb\ncccc-dddd\n');
  });

  it('escapes markup so a code cannot inject HTML into the print window', () => {
    expect(escapeHtml('<img src=x onerror="a()">&\'')).toBe('&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;');
  });
});

describe('RecoveryCodesPanelComponent', () => {
  function create(codes: string[]) {
    TestBed.configureTestingModule({ providers: [provideNzIcons(icons)] });
    const fixture = TestBed.createComponent(RecoveryCodesPanelComponent);
    (fixture.componentRef as ComponentRef<RecoveryCodesPanelComponent>).setInput('codes', codes);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows every code and the copy, download and print actions', () => {
    const { el } = create(['aaaa-bbbb', 'cccc-dddd']);

    expect(el.querySelectorAll('[data-testid="recovery-codes"] .code')).toHaveLength(2);
    expect(el.querySelector('[data-testid="codes-copy"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="codes-download"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="codes-print"]')).not.toBeNull();
  });

  it('tells the host when the acknowledgment changes', () => {
    const { fixture } = create(['aaaa-bbbb']);
    const seen: boolean[] = [];
    fixture.componentInstance.acknowledgedChange.subscribe((value) => seen.push(value));

    fixture.componentInstance['setAcknowledged'](true);
    fixture.componentInstance['setAcknowledged'](false);

    expect(seen).toEqual([true, false]);
  });
});
