/**
 * Client side mirror of the safe formula grammar of the API (no eval, no Function): numbers, strings, variables, arithmetic, comparison, boolean operators
 * and a whitelist of functions. The server evaluates and stores the formula fields; this evaluator only previews the value while the user types.
 */

export type FormulaValue = number | string | boolean | null;
export type FormulaContext = Record<string, unknown>;

export class FormulaError extends Error {}

interface Token {
  kind: 'num' | 'str' | 'lit' | 'id' | 'op';
  text: string;
}
type Node =
  | { t: 'num'; v: number }
  | { t: 'str' | 'lit'; v: string | boolean | null }
  | { t: 'var'; name: string }
  | { t: 'neg' | 'not'; x: Node }
  | { t: 'bin'; op: string; a: Node; b: Node }
  | { t: 'call'; name: string; args: Node[] };

export const FORMULA_FUNCTIONS = [
  'round',
  'ceil',
  'floor',
  'abs',
  'min',
  'max',
  'sum',
  'if',
  'coalesce',
  'concat',
  'days_between',
  'upper',
  'lower',
  'len',
] as const;

const MAX_LENGTH = 1000;
const MAX_DEPTH = 40;

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const char = source[i];
    if (/\s/.test(char)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(char) || (char === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      const start = i;
      while (i < source.length && /[0-9.]/.test(source[i])) {
        i++;
      }
      const text = source.slice(start, i);
      if ((text.match(/\./g) ?? []).length > 1) {
        throw new FormulaError('bad_number');
      }
      tokens.push({ kind: 'num', text });
      continue;
    }
    if (char === '"' || char === "'") {
      const end = source.indexOf(char, i + 1);
      if (end === -1) {
        throw new FormulaError('unterminated_string');
      }
      tokens.push({ kind: 'str', text: source.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(char)) {
      const start = i;
      while (i < source.length && /[A-Za-z0-9_.]/.test(source[i])) {
        i++;
      }
      const word = source.slice(start, i);
      const lower = word.toLowerCase();
      if (['and', 'or', 'not'].includes(lower)) {
        tokens.push({ kind: 'op', text: lower });
      } else if (['true', 'false', 'null'].includes(lower)) {
        tokens.push({ kind: 'lit', text: lower });
      } else {
        tokens.push({ kind: 'id', text: word });
      }
      continue;
    }
    const two = source.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '&&', '||', '<>'].includes(two)) {
      tokens.push({
        kind: 'op',
        text: two === '&&' ? 'and' : two === '||' ? 'or' : two === '<>' ? '!=' : two,
      });
      i += 2;
      continue;
    }
    if ('+-*/%()<>=!,'.includes(char)) {
      tokens.push({ kind: 'op', text: char === '=' ? '==' : char });
      i++;
      continue;
    }
    throw new FormulaError('unexpected_character');
  }
  return tokens;
}

class Parser {
  private position = 0;
  private depth = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): Node {
    const node = this.or();
    if (this.position < this.tokens.length) {
      throw new FormulaError('unexpected_token');
    }
    return node;
  }

  private or(): Node {
    let node = this.and();
    while (this.accept(['or'])) {
      node = { t: 'bin', op: 'or', a: node, b: this.and() };
    }
    return node;
  }

  private and(): Node {
    let node = this.comparison();
    while (this.accept(['and'])) {
      node = { t: 'bin', op: 'and', a: node, b: this.comparison() };
    }
    return node;
  }

  private comparison(): Node {
    let node = this.additive();
    let op = this.accept(['==', '!=', '<=', '>=', '<', '>']);
    while (op) {
      node = { t: 'bin', op, a: node, b: this.additive() };
      op = this.accept(['==', '!=', '<=', '>=', '<', '>']);
    }
    return node;
  }

  private additive(): Node {
    let node = this.multiplicative();
    let op = this.accept(['+', '-']);
    while (op) {
      node = { t: 'bin', op, a: node, b: this.multiplicative() };
      op = this.accept(['+', '-']);
    }
    return node;
  }

  private multiplicative(): Node {
    let node = this.unary();
    let op = this.accept(['*', '/', '%']);
    while (op) {
      node = { t: 'bin', op, a: node, b: this.unary() };
      op = this.accept(['*', '/', '%']);
    }
    return node;
  }

  private unary(): Node {
    if (this.accept(['-'])) {
      return { t: 'neg', x: this.unary() };
    }
    if (this.accept(['!', 'not'])) {
      return { t: 'not', x: this.unary() };
    }
    return this.primary();
  }

  private primary(): Node {
    if (++this.depth > MAX_DEPTH) {
      throw new FormulaError('too_deep');
    }
    const token = this.tokens[this.position++];
    if (!token) {
      throw new FormulaError('unexpected_end');
    }
    let node: Node;
    switch (token.kind) {
      case 'num':
        node = { t: 'num', v: Number(token.text) };
        break;
      case 'str':
        node = { t: 'str', v: token.text };
        break;
      case 'lit':
        node = {
          t: 'lit',
          v: token.text === 'true' ? true : token.text === 'false' ? false : null,
        };
        break;
      case 'id':
        node = this.identifier(token.text);
        break;
      default:
        if (token.text !== '(') {
          throw new FormulaError('unexpected_token');
        }
        node = this.or();
        if (!this.accept([')'])) {
          throw new FormulaError('missing_parenthesis');
        }
    }
    this.depth--;
    return node;
  }

  private identifier(name: string): Node {
    const next = this.tokens[this.position];
    if (next?.kind === 'op' && next.text === '(') {
      const fn = name.toLowerCase();
      if (!(FORMULA_FUNCTIONS as readonly string[]).includes(fn)) {
        throw new FormulaError('unknown_function');
      }
      this.position++;
      const args: Node[] = [];
      const close = this.tokens[this.position];
      if (!(close?.kind === 'op' && close.text === ')')) {
        do {
          args.push(this.or());
        } while (this.accept([',']));
      }
      if (!this.accept([')'])) {
        throw new FormulaError('missing_parenthesis');
      }
      return { t: 'call', name: fn, args };
    }
    return { t: 'var', name };
  }

  private accept(operators: string[]): string | null {
    const token = this.tokens[this.position];
    if (token?.kind === 'op' && operators.includes(token.text)) {
      this.position++;
      return token.text;
    }
    return null;
  }
}

function parse(expression: string): Node {
  if (expression.trim() === '') {
    throw new FormulaError('empty');
  }
  if (expression.length > MAX_LENGTH) {
    throw new FormulaError('too_long');
  }
  return new Parser(tokenize(expression)).parse();
}

function collect(node: Node, found: string[]): void {
  switch (node.t) {
    case 'var':
      found.push(node.name);
      break;
    case 'neg':
    case 'not':
      collect(node.x, found);
      break;
    case 'bin':
      collect(node.a, found);
      collect(node.b, found);
      break;
    case 'call':
      node.args.forEach((arg) => collect(arg, found));
      break;
    default:
      break;
  }
}

const num = (value: unknown): number => {
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : NaN;
  return Number.isFinite(n) ? n : 0;
};

const isNumeric = (value: unknown): boolean =>
  (typeof value === 'number' && Number.isFinite(value)) ||
  (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)));

const truthy = (value: unknown): boolean =>
  ![null, undefined, false, 0, '', '0'].includes(value as never);

const equals = (a: unknown, b: unknown): boolean =>
  isNumeric(a) && isNumeric(b)
    ? Number(a) === Number(b)
    : String(a ?? '') === String(b ?? '') && (a === null) === (b === null);

const compare = (a: unknown, b: unknown): number =>
  isNumeric(a) && isNumeric(b)
    ? Number(a) - Number(b)
    : String(a ?? '').localeCompare(String(b ?? ''));

function lookup(path: string, context: FormulaContext): unknown {
  let value: unknown = context;
  for (const segment of path.split('.')) {
    if (
      value !== null &&
      typeof value === 'object' &&
      Object.hasOwn(value as Record<string, unknown>, segment)
    ) {
      value = (value as Record<string, unknown>)[segment];
    } else {
      return null;
    }
  }
  return Array.isArray(value) || (value !== null && typeof value === 'object') ? null : value;
}

function daysBetween(from: unknown, to: unknown): number | null {
  if (typeof from !== 'string' || typeof to !== 'string' || from === '' || to === '') {
    return null;
  }
  const a = Date.parse(from);
  const b = Date.parse(to);
  return Number.isNaN(a) || Number.isNaN(b) ? null : Math.round((b - a) / 86_400_000);
}

function call(name: string, args: Node[], context: FormulaContext): unknown {
  if (name === 'if') {
    if (args.length !== 3) {
      throw new FormulaError('bad_arguments');
    }
    return truthy(run(args[0], context)) ? run(args[1], context) : run(args[2], context);
  }
  const values = args.map((arg) => run(arg, context));
  switch (name) {
    case 'round': {
      const digits = num(values[1] ?? 0);
      const factor = 10 ** digits;
      return Math.round((num(values[0] ?? 0) + Number.EPSILON) * factor) / factor;
    }
    case 'ceil':
      return Math.ceil(num(values[0] ?? 0));
    case 'floor':
      return Math.floor(num(values[0] ?? 0));
    case 'abs':
      return Math.abs(num(values[0] ?? 0));
    case 'min':
      return values.length ? Math.min(...values.map(num)) : null;
    case 'max':
      return values.length ? Math.max(...values.map(num)) : null;
    case 'sum':
      return values.map(num).reduce((a, b) => a + b, 0);
    case 'coalesce':
      return values.find((v) => v !== null && v !== '' && v !== undefined) ?? null;
    case 'concat':
      return values.map((v) => (v === null || typeof v === 'object' ? '' : String(v))).join('');
    case 'upper':
      return String(values[0] ?? '').toUpperCase();
    case 'lower':
      return String(values[0] ?? '').toLowerCase();
    case 'len':
      return String(values[0] ?? '').length;
    case 'days_between':
      return daysBetween(values[0], values[1]);
    default:
      throw new FormulaError('unknown_function');
  }
}

function binary(op: string, a: Node, b: Node, context: FormulaContext): unknown {
  if (op === 'and') {
    return truthy(run(a, context)) && truthy(run(b, context));
  }
  if (op === 'or') {
    return truthy(run(a, context)) || truthy(run(b, context));
  }
  const left = run(a, context);
  const right = run(b, context);
  switch (op) {
    case '+':
      return num(left) + num(right);
    case '-':
      return num(left) - num(right);
    case '*':
      return num(left) * num(right);
    case '/':
      return num(right) === 0 ? null : num(left) / num(right);
    case '%':
      return num(right) === 0 ? null : num(left) % num(right);
    case '==':
      return equals(left, right);
    case '!=':
      return !equals(left, right);
    case '<':
      return compare(left, right) < 0;
    case '<=':
      return compare(left, right) <= 0;
    case '>':
      return compare(left, right) > 0;
    case '>=':
      return compare(left, right) >= 0;
    default:
      throw new FormulaError('bad_operator');
  }
}

function run(node: Node, context: FormulaContext): unknown {
  switch (node.t) {
    case 'num':
      return node.v;
    case 'str':
    case 'lit':
      return node.v;
    case 'var':
      return lookup(node.name, context);
    case 'neg':
      return -num(run(node.x, context));
    case 'not':
      return !truthy(run(node.x, context));
    case 'bin':
      return binary(node.op, node.a, node.b, context);
    case 'call':
      return call(node.name, node.args, context);
  }
}

function normalise(value: unknown): FormulaValue {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return null;
    }
    const rounded = Math.round(value * 1e6) / 1e6;
    return rounded;
  }
  return typeof value === 'string' || typeof value === 'boolean' || value === null ? value : null;
}

/** Evaluates a formula; throws FormulaError (its message is the error code) when it does not parse. */
export function evaluateFormula(expression: string, context: FormulaContext): FormulaValue {
  return normalise(run(parse(expression), context));
}

/** Syntax check: answers the variables the formula reads or the error code. */
export function formulaVariables(expression: string): {
  variables: string[];
  error: string | null;
} {
  try {
    const found: string[] = [];
    collect(parse(expression), found);
    return { variables: [...new Set(found)], error: null };
  } catch (error) {
    return { variables: [], error: error instanceof FormulaError ? error.message : 'bad_node' };
  }
}
