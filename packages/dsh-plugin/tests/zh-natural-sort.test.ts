import { describe, expect, it } from "vitest";
import { zhNaturalCompare } from "../src/client/zh-natural-sort.js";

function sorted(names: readonly string[]): string[] {
  return [...names].sort(zhNaturalCompare);
}

describe("zh natural compare", () => {
  it("sorts Chinese numeral chapters in reading order", () => {
    expect(sorted([
      "第十二章.md",
      "第一章.md",
      "第十一章.md",
      "第二章.md",
      "第十章.md",
      "第三章.md"
    ])).toEqual([
      "第一章.md",
      "第二章.md",
      "第三章.md",
      "第十章.md",
      "第十一章.md",
      "第十二章.md"
    ]);
  });

  it("parses compound Chinese numerals", () => {
    expect(sorted([
      "第两千章.md",
      "第一百零五章.md",
      "第二十章.md",
      "第十章.md",
      "第一章.md"
    ])).toEqual([
      "第一章.md",
      "第十章.md",
      "第二十章.md",
      "第一百零五章.md",
      "第两千章.md"
    ]);
  });

  it("handles 万 and 亿 groupings", () => {
    expect(sorted([
      "一万二千章.md",
      "第两千章.md",
      "第十章.md"
    ])).toEqual([
      "第十章.md",
      "第两千章.md",
      "一万二千章.md"
    ]);
  });

  it("orders directories written as volumes", () => {
    expect(sorted([
      "第十一卷",
      "第一卷",
      "第二卷"
    ])).toEqual([
      "第一卷",
      "第二卷",
      "第十一卷"
    ]);
  });

  it("merges Arabic and Chinese numeral notations", () => {
    expect(sorted([
      "第十二章",
      "第11章",
      "第2章",
      "第十章",
      "第1章"
    ])).toEqual([
      "第1章",
      "第2章",
      "第十章",
      "第11章",
      "第十二章"
    ]);  });

  it("keeps lone digits out of ordinary words", () => {
    const plain = (left: string, right: string): number =>
      left.localeCompare(right, "zh-Hans-CN", { numeric: true });
    expect(Math.sign(zhNaturalCompare("一般", "二次元"))).toBe(Math.sign(plain("一般", "二次元")));
    expect(Math.sign(zhNaturalCompare("一样", "八宝粥"))).toBe(Math.sign(plain("一样", "八宝粥")));
  });

  it("keeps Arabic numeric collation for ASCII names", () => {
    expect(sorted([
      "chapter-10.md",
      "chapter-2.md"
    ])).toEqual([
      "chapter-2.md",
      "chapter-10.md"
    ]);
  });
});
