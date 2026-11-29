import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@core';
import { ApiaryMapComponent } from './apiary-map.component';
import { mapData, translateSpy } from './beekeeping.testing';

describe('ApiaryMapComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: TranslateService, useValue: translateSpy() }],
    });
  });

  async function render(apiaries = mapData.apiaries, overlaps = mapData.overlaps) {
    const fixture = TestBed.createComponent(ApiaryMapComponent);
    fixture.componentRef.setInput('apiaries', apiaries);
    fixture.componentRef.setInput('overlaps', overlaps);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const root = (fixture: { nativeElement: unknown }) => fixture.nativeElement as HTMLElement;

  it('draws a pin and a foraging circle for every apiary with coordinates', async () => {
    const element = root(await render());

    expect(element.querySelectorAll('g.pin')).toHaveLength(2);
    expect(element.querySelectorAll('svg > circle')).toHaveLength(2);
    expect(element.querySelectorAll('image').length).toBeGreaterThanOrEqual(6);
    expect(element.textContent).toContain('A-1');
    expect(element.textContent).toContain('A-2');
  });

  it('draws the circles that overlap in red', async () => {
    const element = root(await render());
    const strokes = Array.from(element.querySelectorAll('svg > circle')).map((circle) =>
      circle.getAttribute('stroke'),
    );

    expect(strokes).toEqual(['#b91c1c', '#b91c1c']);
  });

  it('draws a circle in amber when nothing overlaps it', async () => {
    const alone = [{ ...mapData.apiaries[0], overlap_count: 0 }];
    const element = root(await render(alone, []));

    expect(element.querySelector('svg > circle')?.getAttribute('stroke')).toBe('#d97706');
  });

  it('sizes the foraging circle for 3 km at the latitude of the apiary', async () => {
    const element = root(await render([{ ...mapData.apiaries[0], overlap_count: 0 }], []));
    const radius = Number(element.querySelector('svg > circle')?.getAttribute('r'));

    expect(radius).toBeGreaterThan(40);
    expect(radius).toBeLessThan(400);
  });

  it('turns the pin of an apiary with hives in withdrawal red', async () => {
    const element = root(await render());
    const fills = Array.from(element.querySelectorAll('g.pin > circle')).map((circle) =>
      circle.getAttribute('fill'),
    );

    expect(fills).toEqual(['#dc2626', '#92400e']);
  });

  it('tells how many apiaries have no coordinates', async () => {
    const element = root(await render());

    expect(element.textContent).toContain('beekeeping.map.unlocated');
  });

  it('emits the apiary of a clicked pin', async () => {
    const fixture = await render();
    const selected = vi.fn();
    fixture.componentInstance.selected.subscribe(selected);

    (root(fixture).querySelector('g.pin') as SVGElement).dispatchEvent(new Event('click'));

    expect(selected).toHaveBeenCalledWith('a-1');
  });

  it('zooms in and out and fits all apiaries again', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;
    const fitted = component.view().zoom;

    component.zoom(1);
    expect(component.view().zoom).toBe(fitted + 1);
    component.zoom(-2);
    expect(component.view().zoom).toBe(fitted - 1);
    component.fit();
    expect(component.view().zoom).toBe(fitted);
  });

  it('pans the map while dragging', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;
    const before = component.view().center;

    component.startDrag({ clientX: 100, clientY: 100 } as PointerEvent);
    component.drag({ clientX: 140, clientY: 90, currentTarget: null } as unknown as PointerEvent);
    component.endDrag();

    expect(component.view().center.x).toBeCloseTo(before.x - 40);
    expect(component.view().center.y).toBeCloseTo(before.y + 10);
  });

  it('stays on northern Italy without apiaries', async () => {
    const fixture = await render([], []);

    expect(fixture.componentInstance.markers()).toEqual([]);
    expect(fixture.componentInstance.view().zoom).toBe(6);
  });
});
