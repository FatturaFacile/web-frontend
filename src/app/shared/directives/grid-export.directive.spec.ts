import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GridExportDirective } from './grid-export.directive';

const exportXlsxMock = vi.fn<
  (columns: { header: string; values: (string | number)[] }[], fileName: string) => Promise<void>
>().mockResolvedValue(undefined);

vi.mock('../utils/export-xlsx', () => ({
  exportXlsx: (...args: [{ header: string; values: (string | number)[] }[], string]) =>
    exportXlsxMock(...args),
}));

@Component({
  imports: [GridExportDirective],
  template: `
    <div class="wrapper">
      <div appGridExport class="host-table">
        <table>
          <thead class="ant-table-thead">
            <tr>
              <th>
                <div class="ant-table-column-sorters">
                  <span class="ant-table-column-title">Category</span>
                  <span class="ant-table-column-sorter-up"></span>
                </div>
              </th>
              <th>
                <div class="ant-table-column-sorters">
                  <span class="ant-table-column-title">Amount</span>
                  <span class="ant-table-column-sorter-up active"></span>
                </div>
              </th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody class="ant-table-tbody">
            <tr class="ant-table-row">
              <td>Hardware</td>
              <td>100.50</td>
              <td>Edit</td>
            </tr>
            <tr class="ant-table-row">
              <td>Hardware</td>
              <td>-20</td>
              <td>Edit</td>
            </tr>
            <tr class="ant-table-row">
              <td></td>
              <td>50</td>
              <td>Edit</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `,
})
class TestHostComponent {}

function ensureInnerTextSupport(): void {
  if (!('innerText' in HTMLElement.prototype)) {
    Object.defineProperty(HTMLElement.prototype, 'innerText', {
      configurable: true,
      get(this: HTMLElement) {
        return this.textContent ?? '';
      },
    });
  }
}

describe('GridExportDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let hostEl: HTMLElement;

  beforeEach(() => {
    ensureInnerTextSupport();
    exportXlsxMock.mockClear();
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
    });
    fixture = TestBed.createComponent(TestHostComponent);
    hostEl = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('inserts toolbar with group-by select and export button before host', () => {
    const bar = hostEl.querySelector('.grid-export-bar');
    const select = hostEl.querySelector<HTMLSelectElement>('[data-testid="grid-group-by"]');
    const button = hostEl.querySelector<HTMLButtonElement>('[data-testid="grid-export-xlsx"]');

    expect(bar).not.toBeNull();
    expect(select).not.toBeNull();
    expect(button).not.toBeNull();

    select!.dispatchEvent(new Event('focus'));
    expect(Array.from(select!.options).map((o) => o.textContent)).toEqual([
      'Raggruppa per…',
      'Category',
      'Amount',
    ]);
  });

  it('refreshes group options on focus/mousedown only when header signature changes', () => {
    const select = hostEl.querySelector<HTMLSelectElement>('[data-testid="grid-group-by"]')!;
    select.dispatchEvent(new Event('focus'));
    const initialSig = select.dataset['signature'];
    expect(initialSig).toBe('|0|1');

    select.dispatchEvent(new Event('focus'));
    expect(select.dataset['signature']).toBe(initialSig);

    const extraTh = document.createElement('th');
    extraTh.innerHTML = '<div class="ant-table-column-sorters"><span>Region</span></div>';
    Object.defineProperty(extraTh, 'innerText', { configurable: true, get: () => 'Region' });
    hostEl.querySelector('.ant-table-thead tr')!.appendChild(extraTh);

    select.dispatchEvent(new Event('mousedown'));
    expect(select.dataset['signature']).not.toBe(initialSig);
    expect(Array.from(select.options).map((o) => o.textContent)).toContain('Region');
  });

  it('groups rows by selected sortable column, sorts ascending if needed, and toggles collapse', () => {
    const select = hostEl.querySelector<HTMLSelectElement>('[data-testid="grid-group-by"]')!;
    const firstSorter = hostEl.querySelectorAll<HTMLElement>('.ant-table-column-sorters')[0];
    const sorterUp = firstSorter.querySelector('.ant-table-column-sorter-up')!;
    let clicks = 0;
    firstSorter.addEventListener('click', () => {
      clicks++;
      if (clicks === 2) {
        sorterUp.classList.add('active');
      }
    });

    select.dispatchEvent(new Event('focus'));
    select.value = '0';
    select.dispatchEvent(new Event('change'));

    expect(clicks).toBe(2);
    const groupRows = hostEl.querySelectorAll<HTMLElement>('.grid-group-row');
    expect(groupRows.length).toBe(2);
    expect(groupRows[0].textContent).toContain('▾ Hardware (2)');
    expect(groupRows[1].textContent).toContain('▾ — (1)');

    const firstGroupTd = groupRows[0].querySelector('td')!;
    firstGroupTd.click();
    expect(groupRows[0].dataset['collapsed']).toBe('true');
    expect(groupRows[0].textContent).toContain('▸ Hardware');
    const dataRows = hostEl.querySelectorAll<HTMLElement>('.ant-table-tbody > tr.ant-table-row');
    expect(dataRows[0].style.display).toBe('none');
    expect(dataRows[0].getAttribute('data-grid-collapsed')).toBe('true');
    expect(dataRows[1].style.display).toBe('none');

    firstGroupTd.click();
    expect(groupRows[0].dataset['collapsed']).toBe('false');
    expect(groupRows[0].textContent).toContain('▾ Hardware');
    expect(dataRows[0].style.display).toBe('');
    expect(dataRows[0].hasAttribute('data-grid-collapsed')).toBe(false);

    // Collapse again and clear grouping while collapsed to cover clearGroupRows reset
    firstGroupTd.click();
    expect(dataRows[0].getAttribute('data-grid-collapsed')).toBe('true');

    select.value = '';
    select.dispatchEvent(new Event('change'));
    expect(hostEl.querySelectorAll('.grid-group-row').length).toBe(0);
    expect(dataRows[0].style.display).toBe('');
    expect(dataRows[0].hasAttribute('data-grid-collapsed')).toBe(false);
  });

  it('ignores unknown group index and re-renders when tbody mutates', async () => {
    const select = hostEl.querySelector<HTMLSelectElement>('[data-testid="grid-group-by"]')!;
    select.dispatchEvent(new Event('focus'));
    const bogusOption = document.createElement('option');
    bogusOption.value = '99';
    select.appendChild(bogusOption);
    select.value = '99';
    select.dispatchEvent(new Event('change'));
    expect(hostEl.querySelectorAll('.grid-group-row').length).toBe(0);

    select.value = '1';
    select.dispatchEvent(new Event('change'));
    expect(hostEl.querySelectorAll('.grid-group-row').length).toBe(3);

    const tbody = hostEl.querySelector('.ant-table-tbody')!;
    const newRow = document.createElement('tr');
    newRow.className = 'ant-table-row';
    newRow.innerHTML = '<td>Software</td><td>999</td><td>Edit</td>';
    tbody.appendChild(newRow);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(hostEl.querySelectorAll('.grid-group-row').length).toBe(4);
  });

  it('exports visible columns to xlsx with numeric conversion', async () => {
    const button = hostEl.querySelector<HTMLButtonElement>('[data-testid="grid-export-xlsx"]')!;
    button.click();
    await vi.waitFor(() => expect(exportXlsxMock).toHaveBeenCalledTimes(1));

    expect(exportXlsxMock).toHaveBeenCalledWith(
      [
        { header: 'Category', values: ['Hardware', 'Hardware', ''] },
        { header: 'Amount', values: [100.5, -20, 50] },
        { header: 'Actions', values: ['Edit', 'Edit', 'Edit'] },
      ],
      'export',
    );
  });

  it('removes toolbar on destroy', () => {
    expect(hostEl.querySelector('.grid-export-bar')).not.toBeNull();
    fixture.destroy();
    expect(hostEl.querySelector('.grid-export-bar')).toBeNull();
  });

  it('handles missing parentElement or missing tbody gracefully', () => {
    @Component({
      imports: [GridExportDirective],
      template: `<div appGridExport><thead class="ant-table-thead"><tr><th><div class="ant-table-column-sorters">Col</div></th></tr></thead></div>`,
    })
    class NoBodyHostComponent {}

    const noBodyFixture = TestBed.createComponent(NoBodyHostComponent);
    const noBodyEl = noBodyFixture.nativeElement as HTMLElement;
    noBodyFixture.detectChanges();

    const select = noBodyEl.querySelector<HTMLSelectElement>('[data-testid="grid-group-by"]')!;
    select.dispatchEvent(new Event('focus'));
    select.value = '0';
    select.dispatchEvent(new Event('change'));
    expect(noBodyEl.querySelectorAll('.grid-group-row').length).toBe(0);
    noBodyFixture.destroy();
  });
});
