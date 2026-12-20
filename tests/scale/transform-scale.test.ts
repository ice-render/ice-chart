import { createScale, formatTick } from '../../src/scale';

describe('percent / indexed / invert 比例尺', () => {
  it('percent：值换算成相对基期的百分比，刻度落在整齐百分比上', () => {
    const scale = createScale('percent', [90, 110], [100, 0], { baseValue: 100 });
    expect(scale.type).toBe('percent');
    expect(scale.map(100)).toBeCloseTo(50, 8);
    expect(scale.map(110)).toBeCloseTo(0, 8);
    expect(scale.map(90)).toBeCloseTo(100, 8);
    expect(scale.invert(scale.map(105))).toBeCloseTo(105, 8);
    expect(scale.fractionOf(110)).toBeCloseTo(1, 8);
    expect(scale.valueAtFraction(0.5)).toBeCloseTo(100, 8);
    expect(formatTick(110, scale, 0)).toBe('10%');
    expect(formatTick(100, scale, 0)).toBe('0%');
    const pcts = scale.ticks(5).map((v) => (v / 100 - 1) * 100);
    // 刻度值是整齐的百分比（±0.001 内为 2.5 的倍数）
    for (const pct of pcts) expect(Math.abs(pct / 2.5 - Math.round(pct / 2.5))).toBeLessThan(1e-6);
  });

  it('indexed：基期 = 100；无 baseValue 时用域下限', () => {
    const scale = createScale('indexed', [50, 150], [100, 0], { baseValue: 50 });
    expect(scale.type).toBe('indexed');
    expect(scale.map(50)).toBeCloseTo(100, 8);
    expect(scale.map(100)).toBeCloseTo(50, 8);
    expect(formatTick(100, scale, 0)).toBe('200');
    const fallback = createScale('indexed', [50, 150], [100, 0]);
    expect(fallback.map(50)).toBeCloseTo(100, 8);
  });

  it('invert：上下翻转线性 / 对数 / percent 轴', () => {
    const normal = createScale('linear', [0, 10], [100, 0]);
    const flipped = createScale('linear', [0, 10], [100, 0], { invert: true });
    expect(normal.map(0)).toBeCloseTo(100, 8);
    expect(normal.map(10)).toBeCloseTo(0, 8);
    expect(flipped.map(0)).toBeCloseTo(0, 8);
    expect(flipped.map(10)).toBeCloseTo(100, 8);
    expect(flipped.invert(flipped.map(4))).toBeCloseTo(4, 8);

    const pct = createScale('percent', [90, 110], [100, 0], { baseValue: 100, invert: true });
    expect(pct.map(110)).toBeCloseTo(100, 8);
    expect(pct.map(90)).toBeCloseTo(0, 8);
  });
});
