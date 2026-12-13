import type { ShortAnswerMode } from "./types";

type Rational = { numerator: bigint; denominator: bigint };

const vulgarFractions: Record<string, readonly [bigint, bigint]> = {
  "½": [1n, 2n], "⅓": [1n, 3n], "⅔": [2n, 3n], "¼": [1n, 4n], "¾": [3n, 4n],
  "⅕": [1n, 5n], "⅖": [2n, 5n], "⅗": [3n, 5n], "⅘": [4n, 5n],
  "⅙": [1n, 6n], "⅚": [5n, 6n], "⅐": [1n, 7n],
  "⅛": [1n, 8n], "⅜": [3n, 8n], "⅝": [5n, 8n], "⅞": [7n, 8n],
  "⅑": [1n, 9n], "⅒": [1n, 10n],
};

function signOf(sign: string): bigint { return sign === "-" ? -1n : 1n; }

function ratio(numerator: bigint, denominator: bigint): Rational {
  return denominator < 0n ? { numerator: -numerator, denominator: -denominator } : { numerator, denominator };
}

export function parseExactNumber(value: string): Rational | null {
  // Restrict both the grammar and input magnitude; never evaluate expressions
  // or use NFKC on numerals (e.g. 2² must not become the integer 22).
  if (value.length > 128) return null;
  const text = value.trim().replace(/[−﹣－]/gu, "-").replace(/＋/gu, "+")
    .replace(/[⁄∕／]/gu, "/").replace(/．/gu, ".").replace(/，/gu, ",")
    .replace(/[０-９]/gu, (digit) => String(digit.charCodeAt(0) - 0xff10));

  const glyph = text.at(-1);
  if (glyph && Object.hasOwn(vulgarFractions, glyph)) {
    const prefix = /^([+-]?)(?:([0-9]+)\s*)?$/u.exec(text.slice(0, -1));
    if (!prefix) return null;
    const [n, d] = vulgarFractions[glyph];
    const whole = BigInt(prefix[2] ?? "0");
    return ratio(signOf(prefix[1]) * (whole * d + n), d);
  }

  const mixed = /^([+-]?)([0-9]+)\s+([0-9]+)\s*\/\s*([0-9]+)$/u.exec(text);
  if (mixed) {
    const [, sign, whole, part, denominatorText] = mixed;
    const n = BigInt(part), d = BigInt(denominatorText);
    if (d === 0n || n >= d) return null;
    return ratio(signOf(sign) * (BigInt(whole) * d + n), d);
  }

  const fraction = /^([+-]?[0-9]+)\s*\/\s*([+-]?[0-9]+)$/u.exec(text);
  if (fraction) {
    const d = BigInt(fraction[2]);
    return d === 0n ? null : ratio(BigInt(fraction[1]), d);
  }

  const decimal = /^([+-]?)(?:([0-9]+)(?:[.,]([0-9]+))?|[.,]([0-9]+))$/u.exec(text);
  if (!decimal) return null;
  const [, sign, integer, decimalPart, leadingFraction] = decimal;
  const digits = decimalPart ?? leadingFraction ?? "";
  return ratio(signOf(sign) * BigInt((integer ?? "0") + digits), 10n ** BigInt(digits.length));
}

export function sameExactNumber(left: Rational, right: Rational): boolean {
  return left.numerator * right.denominator === right.numerator * left.denominator;
}

// If a question visibly asks for a notation or a precision, default to the
// listed spellings even when the generator mistakenly opts into equivalence.
function asksForFormat(prompt: string): boolean {
  return /округл|точност|(?:знак|цифр).{0,16}после.{0,8}(?:запят|точк)|до\s+(?:целых|десят|сот|тысяч)|в\s+виде\s+(?:целого|дроби|числа|процент)|десятичн\p{L}*\s+(?:дроб|числ|запис)|(?:обыкновенн|несократим|смешанн)\p{L}*\s+дроб|только\s+цел|в\s+процентах|значащ\p{L}*\s+цифр|научн\p{L}*\s+запис|формат|round(?:ed|ing)?\b|decimal places?|significant (?:digits|figures)|(?:as|in) (?:an? )?(?:decimal|fraction|integer|percentage|scientific notation)/iu.test(prompt);
}

export function chooseShortAnswerMode(requestedMode: unknown, prompt: string, accepted: string[]): ShortAnswerMode {
  return requestedMode === "numeric-equivalent" && !asksForFormat(prompt) && accepted.length > 0
    && accepted.every((answer) => parseExactNumber(answer) !== null)
    ? "numeric-equivalent" : "exact";
}

export function matchesShortAnswer(mode: ShortAnswerMode | undefined, answer: string, accepted: string[]): boolean {
  if (mode === "numeric-equivalent") {
    const actual = parseExactNumber(answer);
    return actual !== null && accepted.some((candidate) => {
      const expected = parseExactNumber(candidate);
      return expected !== null && sameExactNumber(actual, expected);
    });
  }
  // Preserve the original text comparison for old cached questions, but
  // never fold compatibility characters in explicitly format-sensitive tasks.
  const normalize = (value: string) => value.normalize(mode === "exact" ? "NFC" : "NFKC").trim().replace(/\s+/gu, " ");
  const actual = normalize(answer);
  return accepted.some((candidate) => normalize(candidate) === actual);
}
