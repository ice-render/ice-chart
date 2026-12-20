import { LinearScale } from './LinearScale';
import type { Scale } from './Scale';
import { formatNumberTick } from './format';

/**
 * percent / indexed 比例尺：把原始值按基期换算后走线性比例尺。
 *
 * - percent：`(v / base − 1) × 100`，标签如 `12.5%`；
 * - indexed：`(v / base) × 100`，基期 = 100，标签如 `103.20`。
 *
 * `domain` 仍是**原始值**（与 series 数据同一量纲），`map / invert / fractionOf` 内部换算；
 * `ticks()` 在第 `count` 档的百分比刻度上取整后换回原始值，因此轴刻度落在整齐的百分比上。
 */
export class TransformScale implements Scale {
  public readonly type: 'percent' | 'indexed';
  public domain: [number, number];
  public range: [number, number];
  private base: number;
  private linear: LinearScale;

  constructor(type: 'percent' | 'indexed', domain: [number, number], range: [number, number], base: number) {
    this.type = type;
    this.domain = [domain[0], domain[1]];
    this.range = range;
    this.base = base;
    this.linear = new LinearScale([this.to(domain[0]), this.to(domain[1])], range);
  }

  private to(value: any): number {
    const v = Number(value);
    if (!isFinite(v)) return NaN;
    return this.type === 'percent' ? (v / this.base - 1) * 100 : (v / this.base) * 100;
  }

  private from(transformed: number): number {
    return this.type === 'percent' ? (transformed / 100 + 1) * this.base : (transformed / 100) * this.base;
  }

  public map(value: any): number {
    return this.linear.map(this.to(value));
  }

  public invert(pixel: number): number {
    return this.from(this.linear.invert(pixel));
  }

  public ticks(count = 5): number[] {
    return this.linear.ticks(count).map((v) => this.from(v));
  }

  public bandwidth(): number {
    return 0;
  }

  public bandStart(value: any): number {
    return this.map(value);
  }

  public step(): number {
    const ticks = this.linear.ticks(5);
    return ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 0;
  }

  public isBand(): boolean {
    return false;
  }

  public indexAt(_pixel: number): number {
    return -1;
  }

  public fractionOf(value: any): number {
    return this.linear.fractionOf(this.to(value));
  }

  public valueAtFraction(fraction: number): number {
    return this.from(this.linear.valueAtFraction(fraction));
  }

  public span(): number {
    return this.domain[1] - this.domain[0];
  }

  public format(value: any, _index: number): string {
    const transformed = this.to(value);
    const text = formatNumberTick(transformed, this.step());
    return this.type === 'percent' ? `${text}%` : text;
  }

  public clone(): TransformScale {
    return new TransformScale(this.type, [this.domain[0], this.domain[1]], [this.range[0], this.range[1]], this.base);
  }
}
