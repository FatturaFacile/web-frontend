import { TestBed } from '@angular/core/testing';
import { SourceGroup } from '@domain/supplier-portal/self-billing.models';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, screenProviders, settle } from '../../../../testing/supplier-portal';
import { SourcesTableComponent } from './sources-table.component';

const item = (id: string) => ({ sourceId: id, reference: `GR-${id}`, description: 'Goods', performanceDate: '2028-03-10', quantity: 2, uom: 'PZ', unitPrice: '50.00', netAmount: '100.00', currency: 'EUR', vatRate: 22, vatNature: null });
const groups = [{ items: [item('a'), item('b')] }, { items: [item('c')] }] as unknown as SourceGroup[];

describe('SourcesTableComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: screenProviders(messageSpy()) }));

  async function render(inputs: { groups: SourceGroup[]; selectable?: boolean; selection?: string[] }) {
    const fixture = TestBed.createComponent(SourcesTableComponent);
    fixture.componentRef.setInput('groups', inputs.groups);
    fixture.componentRef.setInput('selectable', inputs.selectable ?? false);
    fixture.componentRef.setInput('selection', inputs.selection ?? []);
    await settle(fixture);
    return fixture;
  }

  it('flattens the items of all the groups into rows', async () => {
    const fixture = await render({ groups });

    expect(bodyRows(fixture.nativeElement)).toHaveLength(3);
    expect(fixture.componentInstance.items().map((entry) => entry.sourceId)).toEqual(['a', 'b', 'c']);
  });

  it('has no checkbox column unless it is selectable', async () => {
    const plain = await render({ groups });
    expect((plain.nativeElement as HTMLElement).querySelector('[data-testid="select-all"]')).toBeNull();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: screenProviders(messageSpy()) });

    const selectable = await render({ groups, selectable: true });
    expect((selectable.nativeElement as HTMLElement).querySelector('[data-testid="select-all"]')).not.toBeNull();
  });

  it('shows the empty message when there is nothing to bill', async () => {
    const fixture = await render({ groups: [] });

    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="sources-empty"]')).not.toBeNull();
    expect(fixture.componentInstance.allSelected()).toBe(false);
  });

  it('emits the selection with the toggled item added or removed', async () => {
    const fixture = await render({ groups, selectable: true, selection: ['a'] });
    const emitted = vi.fn();
    fixture.componentInstance.selectionChange.subscribe(emitted);
    const [first, second] = fixture.componentInstance.items();

    fixture.componentInstance.toggle(second, true);
    fixture.componentInstance.toggle(first, false);

    expect(emitted).toHaveBeenNthCalledWith(1, ['a', 'b']);
    expect(emitted).toHaveBeenNthCalledWith(2, []);
  });

  it('selects and clears everything at once and knows when all are selected', async () => {
    const fixture = await render({ groups, selectable: true, selection: ['a', 'b', 'c'] });
    const emitted = vi.fn();
    fixture.componentInstance.selectionChange.subscribe(emitted);

    expect(fixture.componentInstance.allSelected()).toBe(true);
    fixture.componentInstance.toggleAll(false);
    fixture.componentInstance.toggleAll(true);

    expect(emitted).toHaveBeenNthCalledWith(1, []);
    expect(emitted).toHaveBeenNthCalledWith(2, ['a', 'b', 'c']);
  });
});
