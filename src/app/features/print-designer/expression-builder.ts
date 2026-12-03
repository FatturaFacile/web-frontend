/** Visual rule builder for the conditional visibility expressions (`Document.Currency == 'EUR'`). */

export const EXPRESSION_OPERATORS = ['==', '!=', '>', '>=', '<', '<='] as const;
export type ExpressionOperator = (typeof EXPRESSION_OPERATORS)[number];
export type ExpressionJoiner = 'and' | 'or';
export type RuleValueType = 'string' | 'number' | 'boolean';

export interface ExpressionRule {
  path: string;
  operator: ExpressionOperator;
  value: string;
  valueType: RuleValueType;
}

const PATH = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/;

function literal(rule: ExpressionRule): string {
  if (rule.valueType === 'number') {
    return String(Number(rule.value));
  }
  if (rule.valueType === 'boolean') {
    return rule.value === 'true' ? 'true' : 'false';
  }
  return `'${rule.value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

/** Builds the expression of the rules; rules without a valid path are skipped. */
export function buildExpression(
  rules: readonly ExpressionRule[],
  joiner: ExpressionJoiner = 'and',
): string {
  const glue = joiner === 'and' ? ' && ' : ' || ';
  return rules
    .filter((rule) => PATH.test(rule.path))
    .map((rule) => `${rule.path} ${rule.operator} ${literal(rule)}`)
    .join(glue);
}

const RULE =
  /^([A-Za-z_][A-Za-z0-9_.]*)\s*(===|!==|==|!=|>=|<=|>|<)\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?|true|false)$/;

/** Reads an expression made only of simple comparisons joined by one kind of `&&` / `||`; null when it is more complex. */
export function parseExpression(
  expression: string,
): { rules: ExpressionRule[]; joiner: ExpressionJoiner } | null {
  const text = expression.trim();
  if (text === '') {
    return { rules: [], joiner: 'and' };
  }
  const hasAnd = text.includes('&&');
  const hasOr = text.includes('||');
  if (hasAnd && hasOr) {
    return null;
  }
  const joiner: ExpressionJoiner = hasOr ? 'or' : 'and';
  const parts = text.split(hasOr ? '||' : '&&');
  const rules: ExpressionRule[] = [];
  for (const part of parts) {
    const match = RULE.exec(part.trim());
    if (match === null) {
      return null;
    }
    const raw = match[3];
    let valueType: RuleValueType = 'number';
    let value = raw;
    if (raw === 'true' || raw === 'false') {
      valueType = 'boolean';
    } else if (raw.startsWith("'") || raw.startsWith('"')) {
      valueType = 'string';
      value = raw.slice(1, -1).replace(/\\(.)/g, '$1');
    }
    const operator = match[2].replace('===', '==').replace('!==', '!=') as ExpressionOperator;
    rules.push({ path: match[1], operator, value, valueType });
  }
  return { rules, joiner };
}

/** Light client side check (the server holds the authoritative whitelist): balanced quotes and parentheses, no statement separators. */
export function isPlausibleExpression(expression: string): boolean {
  const text = expression.trim();
  if (text === '') {
    return true;
  }
  if (
    /[;`$\\]|=>|\bfunction\b|\beval\b/.test(
      text.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, ''),
    )
  ) {
    return false;
  }
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quote !== null) {
      if (char === '\\') {
        i += 1;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
    } else if (char === '(') {
      depth += 1;
    } else if (char === ')') {
      depth -= 1;
      if (depth < 0) {
        return false;
      }
    }
  }
  return quote === null && depth === 0;
}
