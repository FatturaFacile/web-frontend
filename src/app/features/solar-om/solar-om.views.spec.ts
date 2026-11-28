import { describe, expect, it } from 'vitest';
import { mapModule, twin } from './solar-om.testing';
import { mapTables } from './thermography.component';
import { twinTreeNodes } from './twin.component';

describe('twinTreeNodes', () => {
  it('has no nodes without a twin', () => {
    expect(twinTreeNodes(null)).toEqual([]);
  });

  it('nests subfield, cabin, inverter, MPPT and string', () => {
    const [subfield] = twinTreeNodes(twin);
    const cabin = subfield.children?.[0];
    const inverter = cabin?.children?.[0];
    const mppt = inverter?.children?.[0];
    const string = mppt?.children?.[0];

    expect(subfield.key).toBe('subfield:sf-1');
    expect(cabin?.key).toBe('cabin:cab-1');
    expect(inverter?.key).toBe('inverter:inv-1');
    expect(mppt?.key).toBe('mppt:m-1');
    expect(string?.key).toBe('string:s-1');
    expect(string?.isLeaf).toBe(true);
  });
});

describe('mapTables', () => {
  it('groups the modules by string and table, row by row and in column order', () => {
    const tables = mapTables([
      mapModule(2, { row_index: 0, col_index: 1 }),
      mapModule(1, { row_index: 0, col_index: 0 }),
      mapModule(3, { row_index: 1, col_index: 0 }),
      mapModule(4, {
        table_code: 'T-02-A',
        string_code: 'INV-01-M1-S2',
        row_index: 0,
        col_index: 0,
      }),
    ]);

    expect(tables).toHaveLength(2);
    expect(tables[0].rows).toHaveLength(2);
    expect(tables[0].rows[0].map((module) => module.position)).toEqual([1, 2]);
    expect(tables[1].tableCode).toBe('T-02-A');
  });

  it('has no tables without modules', () => {
    expect(mapTables([])).toEqual([]);
  });
});
