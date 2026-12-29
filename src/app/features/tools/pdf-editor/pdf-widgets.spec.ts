import { describe, expect, it } from 'vitest';
import { pageWidgets, unifyCheckBoxes, WidgetAnnotation } from './pdf-widgets';

const toBox = ([x, y, right, top]: number[]) => ({ x, y, width: right - x, height: top - y });

const widget = (over: Partial<WidgetAnnotation>): WidgetAnnotation => ({
  id: '1R',
  subtype: 'Widget',
  fieldType: 'Tx',
  fieldName: 'name',
  rect: [0, 0, 100, 20],
  ...over,
});

describe('PDF form widgets', () => {
  it('reads text fields with their limits', () => {
    const { widgets, values } = pageWidgets(
      [
        widget({
          fieldValue: 'Ada',
          multiLine: true,
          maxLen: 10,
          password: true,
          readOnly: true,
          defaultAppearanceData: { fontSize: 9 },
        }),
      ],
      2,
      toBox,
    );

    expect(values).toEqual({ name: 'Ada' });
    expect(widgets[0]).toMatchObject({
      kind: 'text',
      page: 2,
      multiline: true,
      maxLength: 10,
      password: true,
      readOnly: true,
      fontSize: 9,
      box: { x: 0, y: 0, width: 100, height: 20 },
    });
  });

  it('reads single and multiple choices', () => {
    const options = [{ exportValue: 'a', displayValue: 'A' }];
    const { widgets, values } = pageWidgets(
      [
        widget({ fieldType: 'Ch', fieldName: 'one', fieldValue: ['a'], options }),
        widget({ fieldType: 'Ch', fieldName: 'many', fieldValue: ['a'], multiSelect: true }),
        widget({ fieldType: 'Ch', fieldName: 'none', fieldValue: [] }),
      ],
      0,
      toBox,
    );

    expect(values).toEqual({ one: 'a', many: ['a'], none: '' });
    expect(widgets[0].options).toEqual([{ value: 'a', label: 'A' }]);
  });

  it('reads check boxes and radio buttons', () => {
    const radio = { fieldType: 'Btn', radioButton: true, fieldName: 'pay', fieldValue: 'card' };
    const { values } = pageWidgets(
      [
        widget({
          fieldType: 'Btn',
          checkBox: true,
          fieldName: 'ok',
          fieldValue: 'Yes',
          exportValue: 'Yes',
        }),
        widget({
          fieldType: 'Btn',
          checkBox: true,
          fieldName: 'no',
          fieldValue: 'Off',
          exportValue: 'Yes',
        }),
        widget({ ...radio, buttonValue: 'cash' }),
        widget({ ...radio, buttonValue: 'card' }),
        widget({ ...radio, buttonValue: 'bank' }),
      ],
      0,
      toBox,
    );

    expect(values).toEqual({ ok: true, no: false, pay: 'card' });
  });

  it('leaves out push buttons, signatures, hidden and unnamed fields', () => {
    expect(
      pageWidgets(
        [
          widget({ fieldType: 'Btn', pushButton: true }),
          widget({ fieldType: 'Sig' }),
          widget({ hidden: true }),
          widget({ fieldName: '' }),
          widget({ subtype: 'Link' }),
        ],
        0,
        toBox,
      ).widgets,
    ).toEqual([]);
  });

  it('edits check boxes with different values as radio buttons', () => {
    const boxes = [
      widget({
        fieldType: 'Btn',
        checkBox: true,
        fieldName: 'size',
        fieldValue: 'L',
        exportValue: 'S',
      }),
      widget({
        fieldType: 'Btn',
        checkBox: true,
        fieldName: 'size',
        fieldValue: 'L',
        exportValue: 'L',
      }),
    ];
    const read = pageWidgets(boxes, 0, toBox);

    const unified = unifyCheckBoxes(read.widgets, read.values, boxes);

    expect(unified.widgets.map((box) => box.kind)).toEqual(['radio', 'radio']);
    expect(unified.values).toEqual({ size: 'L' });
    expect(unifyCheckBoxes(read.widgets, {}, []).values).toEqual({ size: '' });
  });
});
