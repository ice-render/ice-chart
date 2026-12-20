import { normalizeOption } from '../../src/option/normalize';
import { createChart } from '../../src/index';
import { appendRawItems } from '../../src/internal';
import { BandScale } from '../../src/scale/BandScale';
import { LinearScale } from '../../src/scale/LinearScale';
import { resolveChartTheme } from '../../src/theme/chartTheme';
import { LineSeries } from '../../src/components/series/LineSeries';
import { BarSeries } from '../../src/components/series/BarSeries';

/**
 * 类目轴上的**惰性原始点（raw 虚拟系列）**：
 * ① 类目序单调标志的建立与增量维护；
 * ② `xFrom` 在点数不齐时的「前缀别名」；
 * ③ 类目轴缩放后的可见窗口（折线 / 量柱不再按全量 1M 扫）。
 */
const rows = (count: number, from = 0): any[] =>
  Array.from({ length: count }, (_, k) => [`D${from + k}`, 10 + ((from + k) % 7)]);

const theme = resolveChartTheme('light');
const plot = { x: 0, y: 0, width: 400, height: 300 };

function normalize(series: any[], extra: any = {}): any {
  return normalizeOption({
    xAxis: { type: 'category' },
    yAxis: {},
    series,
    ...extra,
  } as any);
}

function bandCoord(domain: any[]) {
  return {
    plot,
    canvas: { x: 0, y: 0, width: 400, height: 300 },
    xScale: new BandScale(domain, [0, 400], { paddingInner: 0.2, paddingOuter: 0.1 }),
    yScale: new LinearScale([0, 20], [300, 0]),
    theme: theme as any,
  };
}

describe('惰性原始点：类目序单调标志', () => {
  it('递增类目序为 true，重复出现的旧类目会打破单调', () => {
    const ordered = normalize([{ id: 'a', type: 'line', virtual: true, data: rows(5) }]);
    expect(ordered.series[0].raw.categoryMonotonic).toBe(true);

    const repeated = normalize([{ id: 'a', type: 'line', virtual: true, data: [['A', 1], ['B', 2], ['A', 3]] }]);
    expect(repeated.series[0].raw.categoryMonotonic).toBe(false);
  });

  it('转环后重建类目表，追加时增量维护（单调保持 true，回补旧类目置 false）', () => {
    const norm = normalize([{ id: 'a', type: 'line', virtual: true, data: rows(5) }]);
    const store: any = norm.series[0].raw;
    // 窗口 5：转环只留最后 5 项，再追加 D5 → D1..D5
    appendRawItems(store, [['D5', 12]], 5);
    expect(store.capacity).toBe(5);
    expect(store.categories).toEqual(['D1', 'D2', 'D3', 'D4', 'D5']);
    expect(store.categoryMonotonic).toBe(true);

    // 追加一个已存在的旧类目 D2：逻辑序列末尾是 D5 → D2，类目序回退 → 置 false
    appendRawItems(store, [['D2', 13]], 5);
    expect(store.categoryMonotonic).toBe(false);
  });
});

describe('xFrom：点数不齐时的前缀别名', () => {
  it('派生系列是来源的类目前缀 → 仍从合并里摘掉，轴域只来自来源', () => {
    const norm = normalize([
      { id: 'k', type: 'line', virtual: true, data: rows(4) },
      { id: 'ma', type: 'line', virtual: true, xFrom: 'k', data: rows(3) },
    ]);
    expect(norm.xAxis.domain).toEqual(['D0', 'D1', 'D2', 'D3']);
  });

  it('前缀不成立（含来源里没有的类目）→ 不能摘，合并域必须包含它', () => {
    const norm = normalize([
      { id: 'k', type: 'line', virtual: true, data: rows(4) },
      { id: 'ma', type: 'line', virtual: true, xFrom: 'k', data: [['D0', 1], ['X', 2], ['D2', 3]] },
    ]);
    expect(norm.xAxis.domain).toEqual(['D0', 'D1', 'D2', 'D3', 'X']);
  });

  it('等长别名照旧生效（契约：同一张 x 表）', () => {
    const norm = normalize([
      { id: 'k', type: 'line', virtual: true, data: rows(4) },
      { id: 'ma', type: 'line', virtual: true, xFrom: 'k', data: [['Q0', 1], ['Q1', 2], ['Q2', 3], ['Q3', 4]] },
    ]);
    expect(norm.xAxis.domain).toEqual(['D0', 'D1', 'D2', 'D3']);
  });
});

describe('类目轴缩放的可见窗口（raw 虚拟系列）', () => {
  it('折线：只画窗口内的点，不再全量扫描', () => {
    const norm = normalize([{ id: 'ma', type: 'line', virtual: true, data: rows(1000) }]);
    const series: any = norm.series[0];
    const component: any = new LineSeries(series, { left: 0, top: 0, width: 400, height: 300 });
    // 视窗缩到最后 20 个类目（与归一化裁剪后的 x 域一致）
    component.setCoord(bandCoord(series.raw.categories.slice(980)));
    expect(component.xMonotonic).toBe(true);
    const win = component.virtualVisibleWindow(8);
    expect(win.i0).toBeGreaterThanOrEqual(978);
    expect(win.i1).toBeLessThanOrEqual(999);
    expect(win.i1 - win.i0).toBeLessThan(30);
    const sequence = component.renderSequence();
    expect(sequence.pts.length).toBeGreaterThanOrEqual(19);
    expect(sequence.pts.length).toBeLessThan(35);
    expect(component.pixels.length).toBe(0);
  });

  it('量柱：缩放后不再误判稠密，命中与绘制都只覆盖可见窗口，且不物化 effective', () => {
    const values = rows(4000).map((r, i) => [`D${i}`, 10 + (i % 5)]);
    const norm = normalize([{ id: 'v', type: 'bar', virtual: true, data: values }]);
    const series: any = norm.series[0];
    const component: any = new BarSeries(series, { left: 0, top: 0, width: 400, height: 300 });
    component.setCoord(bandCoord(series.raw.categories.slice(3980)));
    expect(component.shouldDrawDense(component.coord)).toBe(false);

    const rects: any[] = [];
    component.ctx = {
      fillStyle: '',
      beginPath: () => undefined,
      save: () => undefined,
      restore: () => undefined,
      rect: () => undefined,
      clip: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      arcTo: () => undefined,
      closePath: () => undefined,
      fill: () => rects.push(1),
      createLinearGradient: () => ({ addColorStop: () => undefined }),
      lineJoin: '',
      lineCap: '',
      globalAlpha: 1,
    };
    const spy = jest.spyOn(component, 'barRectAt');
    component.doRender();
    // 只扫可见窗口（含两侧各 1 根 pad），不是 4000 根
    expect(spy.mock.calls.length).toBeLessThan(30);
    expect(rects.length).toBeGreaterThanOrEqual(19);
    // 虚拟系列不用物化 effective 数组
    expect(component.effective.length).toBe(0);

    // 命中：可见窗口里的一根能按自己的矩形命中
    const target = component.barRectAt(3990)!;
    const hit = component.hitTestIndex(target.x + target.width / 2, target.y + target.height / 2);
    expect(hit).toBe(3990);
  });

  it('量柱：全量窗口仍然走稠密聚合，且稠密绘制不物化 effective', () => {
    const values = rows(4000).map((r, i) => [`D${i}`, 10 + (i % 5)]);
    const norm = normalize([{ id: 'v', type: 'bar', virtual: true, data: values }]);
    const series: any = norm.series[0];
    const component: any = new BarSeries(series, { left: 0, top: 0, width: 400, height: 300 });
    component.setCoord(bandCoord(series.raw.categories.slice()));
    expect(component.shouldDrawDense(component.coord)).toBe(true);
    const fillRects: any[] = [];
    component.ctx = {
      fillStyle: '',
      fillRect: (x: number, y: number, w: number, h: number) => fillRects.push({ x, y, w, h }),
      beginPath: () => undefined,
      save: () => undefined,
      restore: () => undefined,
      rect: () => undefined,
      clip: () => undefined,
      lineJoin: '',
      lineCap: '',
      globalAlpha: 1,
    };
    component.doRender();
    expect(fillRects.length).toBeGreaterThan(0);
    expect(fillRects.length).toBeLessThanOrEqual(400);
    expect(component.effective.length).toBe(0);
  });
});

describe('量柱环形态按需取最新值（不物化 effective 也不读到旧值）', () => {
  it('appendData(..., { maxPoints }) 后最后一根柱的矩形按新值计算', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 300;
    document.body.appendChild(canvas);
    const chart = createChart(
      canvas,
      {
        legend: { show: false },
        animation: { enabled: false },
        xAxis: { type: 'category' },
        yAxis: {},
        series: [{ id: 'v', type: 'bar', name: '量柱', virtual: true, data: rows(10).map((r, i) => [`D${i}`, 10 + i]) }],
      } as any,
      { renderMode: 'dirty-rect' }
    );
    try {
      await chart.render();
      const before: any = chart.seriesComponents[0];
      expect(before.barRectAt(9)!.height).toBeGreaterThan(0);

      // 窗口 6：转环只留最后 6 项（D4..D9），再追加 D10=100 → 逻辑末项是 100 那根
      chart.appendData('v', [['D10', 100]], { maxPoints: 6 });
      await chart.render();
      const comp: any = chart.seriesComponents[0];
      const first = comp.barRectAt(0)!; // D5 = 15
      const last = comp.barRectAt(5)!; // D10 = 100
      expect(last.height).toBeGreaterThan(first.height * 3);
      // 虚拟系列不物化 effective 数组，也不靠旧的像素缓存
      expect(comp.effective.length).toBe(0);
    } finally {
      chart.destroy();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
  });
});
