/**
 * Chinese-numeral-aware natural name comparator.
 *
 * `localeCompare(…, "zh-Hans-CN", { numeric: true })` handles Arabic digits
 * ("第2章" < "第10章") but the ICU zh collation has no notion of Chinese
 * numerals, so 第一章/第二章/第十章/第十一章 fall back to pinyin-ish order.
 * This module segments a name into Arabic-digit runs, pure Chinese-numeral
 * runs, and plain-text runs, converts numeral runs to integers, and compares
 * segment by segment so both notations sort numerically.
 */

const ZH_DIGITS: Readonly<Record<string, number>> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9
};

const ZH_UNITS: Readonly<Record<string, number>> = {
  十: 10,
  百: 100,
  千: 1000,
  万: 10000,
  亿: 100000000
};

const ZH_NUMERAL_CHARS = new Set([...Object.keys(ZH_DIGITS), ...Object.keys(ZH_UNITS)]);

/** Characters that make a lone Chinese digit read as an ordinal ("第X", "X章"). */
const ORDINAL_CONTEXT = new Set([
  "第",
  "章",
  "节",
  "话",
  "卷",
  "部",
  "集",
  "回",
  "季",
  "期",
  "篇",
  "（",
  "【",
  "〔",
  "(",
  "["
]);

type Segment =
  | { readonly kind: "numeral"; readonly value: number; readonly text: string }
  | { readonly kind: "text"; readonly text: string };

function parseZhNumber(token: string): number {
  let result = 0;
  let section = 0;
  let current = 0;
  for (const char of token) {
    const digit = ZH_DIGITS[char];
    if (digit !== undefined) {
      current = digit;
      continue;
    }
    const unit = ZH_UNITS[char];
    if (unit === undefined) continue;
    if (unit >= 10000) {
      result += (section + current) * unit;
      section = 0;
      current = 0;
      continue;
    }
    section += (current || 1) * unit;
    current = 0;
  }
  return result + section + current;
}

function isZhNumeralRun(token: string): boolean {
  return [...token].every((char) => ZH_NUMERAL_CHARS.has(char));
}

function segmentsOf(name: string): readonly Segment[] {
  const segments: Segment[] = [];
  let index = 0;
  while (index < name.length) {
    const char = name[index] ?? "";
    if (/[0-9]/u.test(char)) {
      let end = index + 1;
      while (end < name.length && /[0-9]/u.test(name[end] ?? "")) end += 1;
      const text = name.slice(index, end);
      segments.push({ kind: "numeral", value: Number(text), text });
      index = end;
      continue;
    }
    if (ZH_NUMERAL_CHARS.has(char)) {
      let end = index + 1;
      while (end < name.length && ZH_NUMERAL_CHARS.has(name[end] ?? "")) end += 1;
      const text = name.slice(index, end);
      // Multi-char runs (十一, 一百零五) are always numerals; a lone digit only
      // counts as one when the neighbours read like an ordinal, so 一般/一样
      // keep their ordinary collation order.
      const previous = index > 0 ? (name[index - 1] ?? "") : "";
      const following = end < name.length ? (name[end] ?? "") : "";
      const ordinal = text.length > 1 || ORDINAL_CONTEXT.has(previous) || ORDINAL_CONTEXT.has(following);
      if (ordinal && isZhNumeralRun(text)) {
        segments.push({ kind: "numeral", value: parseZhNumber(text), text });
      } else {
        segments.push({ kind: "text", text });
      }
      index = end;
      continue;
    }
    let end = index + 1;
    while (end < name.length && !ZH_NUMERAL_CHARS.has(name[end] ?? "") && !/[0-9]/u.test(name[end] ?? "")) end += 1;
    segments.push({ kind: "text", text: name.slice(index, end) });
    index = end;
  }
  return segments;
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, "zh-Hans-CN", { numeric: true });
}

export function zhNaturalCompare(left: string, right: string): number {
  const leftSegments = segmentsOf(left);
  const rightSegments = segmentsOf(right);
  const shared = Math.min(leftSegments.length, rightSegments.length);
  for (let index = 0; index < shared; index += 1) {
    const leftSegment = leftSegments[index];
    const rightSegment = rightSegments[index];
    if (leftSegment === undefined || rightSegment === undefined) break;
    if (leftSegment.kind === "numeral" && rightSegment.kind === "numeral") {
      if (leftSegment.value !== rightSegment.value) return leftSegment.value - rightSegment.value;
      continue;
    }
    const order = compareText(leftSegment.text, rightSegment.text);
    if (order !== 0) return order;
  }
  return leftSegments.length - rightSegments.length;
}
