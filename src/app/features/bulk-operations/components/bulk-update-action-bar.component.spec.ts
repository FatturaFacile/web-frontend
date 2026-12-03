import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService } from '@core';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BulkOperationActions } from '../data-access/bulk-operation-actions.service';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { CATALOG } from '../testing/bulk-operations.fixtures';
import { BulkUpdateActionBarComponent } from './bulk-update-action-bar.component';

describe('BulkUpdateActionBarComponent', () => {
  let fixture: ComponentFixture<BulkUpdateActionBarComponent>;

  const button = (): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement;

  async function render(ids: string[]): Promise<void> {
    fixture = TestBed.createComponent(BulkUpdateActionBarComponent);
    fixture.componentRef.setInput('entityKey', 'customers');
    fixture.componentRef.setInput('selectedIds', ids);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BulkUpdateActionBarComponent],
      providers: [
        { provide: BulkOperationsApi, useValue: { getCatalog: vi.fn(() => of(CATALOG)) } },
        { provide: BulkOperationActions, useValue: { rollback: vi.fn() } },
        {
          provide: I18nService,
          useValue: {
            dictionaryLocale: () => 'it-CH',
            translate: (key: string) => key,
            instant: (key: string) => key,
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  it('is disabled while nothing is selected', async () => {
    await render([]);
    expect(button().disabled).toBe(true);
  });

  it('is enabled with a selection and opens the update panel prefilled with it', async () => {
    await render(['c-1', 'c-2']);
    expect(button().disabled).toBe(false);

    button().click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const panel = document.body.querySelector('app-bulk-update-panel');
    expect(panel).not.toBeNull();
    expect(panel?.textContent).toContain('BULKUI.update.selection');
    expect(panel?.textContent).toContain('BULKUI.update.idsCount');
  });

  it('emits closed when the drawer is closed', async () => {
    await render(['c-1']);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    button().click();
    fixture.componentInstance.close();

    expect(closed).toHaveBeenCalledTimes(1);
  });
});
