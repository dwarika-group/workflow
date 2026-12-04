import { STEP_COLOR_OPTIONS } from 'utils/stepColors';

export type FormulaValueType = 'number' | 'text';

export type FormulaFieldValue = { type: 'number'; value: number } | { type: 'text'; value: string };

const COLOR_MARK = String.fromCharCode(1);
const BULLET = '●';
const THEME_TINTS = new Map([
    ['TINT.E', 'error.main'],
    ['TINT.W', 'warning.main'],
    ['TINT.S', 'success.main'],
]);

const encodeColorText = (hex: string, text: string): string => `${COLOR_MARK}${hex}${COLOR_MARK}${text}${COLOR_MARK}`;
const encodeColorBullet = (hex: string): string => encodeColorText(hex, BULLET);

const buildColorRegex = (): RegExp =>
    new RegExp(`${COLOR_MARK}([^${COLOR_MARK}]*)${COLOR_MARK}([^${COLOR_MARK}]*)${COLOR_MARK}`, 'g');

export interface ColorTextSegment {
    text: string;
    color?: string;
}

export const splitColorSegments = (value: string): ColorTextSegment[] => {
    const segments: ColorTextSegment[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    const regex = buildColorRegex();
    while ((match = regex.exec(value))) {
        if (match.index > lastIndex) segments.push({ text: value.slice(lastIndex, match.index) });
        segments.push({ text: match[2]!, color: match[1] });
        lastIndex = match.index + match[0].length;
    }
    if (lastIndex < value.length) segments.push({ text: value.slice(lastIndex) });
    return segments;
};

export type FieldResolver = (label: string) => FormulaFieldValue | undefined;
export type LinkFieldResolver = (label: string, step?: number) => FormulaFieldValue | undefined;

export interface FormulaDef {
    label: string;
    formula: string;
}

export type FormulaEvalResult = ({ ok: true } & FormulaFieldValue) | { ok: false; error: string };

type CompareOp = '>' | '<' | '>=' | '<=' | '==' | '!=';
type ArithOp = '+' | '-' | '*' | '/';

type TokenType =
    | 'NUMBER'
    | 'STRING'
    | 'IDENT'
    | 'OP'
    | 'CMP'
    | 'ASSIGN'
    | 'AMP'
    | 'QUESTION'
    | 'COLON'
    | 'COMMA'
    | 'LPAREN'
    | 'RPAREN'
    | 'EOF';

interface Token {
    type: TokenType;
    value: string;
}

class FormulaSyntaxError extends Error {}

const tokenText = (token: Token): string => (token.value === '' ? 'end of formula' : `"${token.value}"`);

const CMP_TOKENS = ['>=', '<=', '==', '!=', '>', '<'] as const;

const tokenize = (source: string): Token[] => {
    const tokens: Token[] = [];
    let i = 0;
    while (i < source.length) {
        const ch = source[i]!;
        if (/\s/.test(ch)) {
            i += 1;
            continue;
        }
        if (ch === '(') {
            tokens.push({ type: 'LPAREN', value: ch });
            i += 1;
            continue;
        }
        if (ch === ')') {
            tokens.push({ type: 'RPAREN', value: ch });
            i += 1;
            continue;
        }
        if (ch === '?') {
            tokens.push({ type: 'QUESTION', value: ch });
            i += 1;
            continue;
        }
        if (ch === ':') {
            tokens.push({ type: 'COLON', value: ch });
            i += 1;
            continue;
        }
        if (ch === ',') {
            tokens.push({ type: 'COMMA', value: ch });
            i += 1;
            continue;
        }
        if (ch === '&') {
            tokens.push({ type: 'AMP', value: ch });
            i += 1;
            continue;
        }
        const cmp = CMP_TOKENS.find((op) => source.startsWith(op, i));
        if (cmp) {
            tokens.push({ type: 'CMP', value: cmp });
            i += cmp.length;
            continue;
        }
        if (ch === '=') {
            tokens.push({ type: 'ASSIGN', value: ch });
            i += 1;
            continue;
        }
        if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
            tokens.push({ type: 'OP', value: ch });
            i += 1;
            continue;
        }
        if (ch === '"' || ch === "'") {
            const quote = ch;
            let j = i + 1;
            let value = '';
            while (j < source.length && source[j] !== quote) {
                value += source[j];
                j += 1;
            }
            if (j >= source.length) throw new FormulaSyntaxError('Unterminated string.');
            tokens.push({ type: 'STRING', value });
            i = j + 1;
            continue;
        }
        if (/[0-9.]/.test(ch)) {
            let j = i;
            let value = '';
            while (j < source.length && /[0-9.]/.test(source[j]!)) {
                value += source[j];
                j += 1;
            }
            tokens.push({ type: 'NUMBER', value });
            i = j;
            continue;
        }
        if (/[A-Za-z_]/.test(ch)) {
            let j = i;
            let value = '';
            while (j < source.length && /[A-Za-z0-9_]/.test(source[j]!)) {
                value += source[j];
                j += 1;
            }
            if (value === 'TINT' && /^\.[EWS](?![A-Za-z0-9_])/.test(source.slice(j))) {
                value += source.slice(j, j + 2);
                j += 2;
            }
            tokens.push({ type: 'IDENT', value });
            i = j;
            continue;
        }
        throw new FormulaSyntaxError(`Unexpected character "${ch}".`);
    }
    tokens.push({ type: 'EOF', value: '' });
    return tokens;
};

type Node =
    | { kind: 'number'; value: number }
    | { kind: 'string'; value: string }
    | { kind: 'ref'; source: 'HEAD' | 'STEP'; label: Node; step?: Node }
    | { kind: 'color'; index: Node; content?: Node }
    | { kind: 'binary'; op: ArithOp; left: Node; right: Node }
    | { kind: 'compare'; op: CompareOp; left: Node; right: Node }
    | { kind: 'ternary'; condition: Node; whenTrue: Node; whenFalse: Node }
    | { kind: 'let'; name: string; value: Node; body: Node }
    | { kind: 'var'; name: string };

const RESERVED_NAMES = new Set(['TINT', 'HEAD', 'STEP', 'HIDE', ...THEME_TINTS.keys()]);

class Parser {
    private tokens: Token[];
    private pos = 0;

    constructor(tokens: Token[]) {
        this.tokens = tokens;
    }

    private peek(): Token {
        return this.tokens[this.pos]!;
    }

    private next(): Token {
        const token = this.tokens[this.pos]!;
        this.pos += 1;
        return token;
    }

    private expect(type: TokenType): Token {
        const token = this.next();
        if (token.type !== type) throw new FormulaSyntaxError(`Expected ${type} but found ${tokenText(token)}.`);
        return token;
    }

    parse(): Node {
        const node = this.parseSequence();
        this.expect('EOF');
        return node;
    }

    private parseSequence(): Node {
        if (this.peek().type === 'IDENT' && this.tokens[this.pos + 1]?.type === 'ASSIGN') {
            const name = this.next().value;
            if (RESERVED_NAMES.has(name)) throw new FormulaSyntaxError(`Cannot use "${name}" as a variable name.`);
            this.next();
            const value = this.parseExpr();
            this.expect('AMP');
            const body = this.parseSequence();
            return { kind: 'let', name, value, body };
        }
        return this.parseExpr();
    }

    private parseExpr(): Node {
        return this.parseTernary();
    }

    private parseTernary(): Node {
        const condition = this.parseComparison();
        if (this.peek().type !== 'QUESTION') return condition;
        this.next();
        const whenTrue = this.parseTernary();
        this.expect('COLON');
        const whenFalse = this.parseTernary();
        return { kind: 'ternary', condition, whenTrue, whenFalse };
    }

    private parseComparison(): Node {
        let node = this.parseAdd();
        if (this.peek().type === 'CMP') {
            const op = this.next().value as CompareOp;
            node = { kind: 'compare', op, left: node, right: this.parseAdd() };
        }
        return node;
    }

    private parseAdd(): Node {
        let node = this.parseTerm();
        while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
            const op = this.next().value as '+' | '-';
            node = { kind: 'binary', op, left: node, right: this.parseTerm() };
        }
        return node;
    }

    private parseTerm(): Node {
        let node = this.parseFactor();
        while (this.peek().type === 'OP' && (this.peek().value === '*' || this.peek().value === '/')) {
            const op = this.next().value as '*' | '/';
            node = { kind: 'binary', op, left: node, right: this.parseFactor() };
        }
        return node;
    }

    private parseFactor(): Node {
        const token = this.peek();

        if (token.type === 'LPAREN') {
            this.next();
            const node = this.parseExpr();
            this.expect('RPAREN');
            return node;
        }

        if (token.type === 'NUMBER') {
            this.next();
            return { kind: 'number', value: Number(token.value) };
        }

        if (token.type === 'STRING') {
            this.next();
            return { kind: 'string', value: token.value };
        }

        const themeTint = token.type === 'IDENT' ? THEME_TINTS.get(token.value) : undefined;
        if (themeTint) {
            this.next();
            const index: Node = { kind: 'string', value: themeTint };
            if (this.peek().type !== 'LPAREN') return index;
            this.next();
            const content = this.peek().type === 'RPAREN' ? undefined : this.parseExpr();
            this.expect('RPAREN');
            return { kind: 'color', index, content };
        }

        if (token.type === 'IDENT' && token.value === 'TINT') {
            this.next();
            this.expect('LPAREN');
            const index = this.parseExpr();
            let content: Node | undefined;
            if (this.peek().type === 'COMMA') {
                this.next();
                content = this.parseExpr();
            }
            this.expect('RPAREN');
            return { kind: 'color', index, content };
        }

        if (token.type === 'IDENT' && (token.value === 'HEAD' || token.value === 'STEP')) {
            this.next();
            this.expect('LPAREN');
            let step: Node | undefined;
            let label = this.parseExpr();
            if (token.value === 'STEP' && this.peek().type === 'COMMA') {
                this.next();
                step = label;
                label = this.parseExpr();
            }
            this.expect('RPAREN');
            return { kind: 'ref', source: token.value, label, step };
        }

        if (token.type === 'IDENT') {
            this.next();
            if (this.peek().type === 'LPAREN') throw new FormulaSyntaxError(`Unknown function "${token.value}".`);
            return { kind: 'var', name: token.value };
        }

        throw new FormulaSyntaxError(
            token.value === '' ? 'Unexpected end token.' : `Unexpected token "${token.value}".`,
        );
    }

    parseHideCall(): Node[] | null {
        if (this.peek().type !== 'IDENT' || this.peek().value !== 'HIDE') return null;
        this.next();
        if (this.peek().type !== 'LPAREN') return null;
        this.next();
        const args = [this.parseExpr()];
        while (this.peek().type === 'COMMA') {
            this.next();
            args.push(this.parseExpr());
        }
        if (this.peek().type !== 'RPAREN') return null;
        this.next();
        if (this.peek().type !== 'EOF') return null;
        return args;
    }
}

export const parseFormula = (source: string): Node => new Parser(tokenize(source)).parse();

const toNumberValue = (value: FormulaFieldValue, context: string): number => {
    if (value.type === 'number') return value.value;
    const n = Number(value.value);
    if (!Number.isFinite(n) || value.value.trim() === '') {
        throw new FormulaSyntaxError(`${context} requires a number, got "${value.value}".`);
    }
    return n;
};

const applyOp = (op: ArithOp, left: FormulaFieldValue, right: FormulaFieldValue): FormulaFieldValue => {
    if (op === '+' && (left.type === 'text' || right.type === 'text')) {
        return { type: 'text', value: `${left.value}${right.value}` };
    }
    if (left.type !== 'number' || right.type !== 'number') {
        throw new FormulaSyntaxError(`"${op}" requires number fields.`);
    }
    switch (op) {
        case '+':
            return { type: 'number', value: left.value + right.value };
        case '-':
            return { type: 'number', value: left.value - right.value };
        case '*':
            return { type: 'number', value: left.value * right.value };
        case '/':
            if (right.value === 0) throw new FormulaSyntaxError('Division by zero.');
            return { type: 'number', value: left.value / right.value };
    }
};

const applyCompare = (op: CompareOp, left: FormulaFieldValue, right: FormulaFieldValue): boolean => {
    if (op === '==') return left.type === right.type && left.value === right.value;
    if (op === '!=') return !(left.type === right.type && left.value === right.value);
    if (left.type !== 'number' || right.type !== 'number') {
        throw new FormulaSyntaxError(`"${op}" requires number fields.`);
    }
    switch (op) {
        case '>':
            return left.value > right.value;
        case '<':
            return left.value < right.value;
        case '>=':
            return left.value >= right.value;
        case '<=':
            return left.value <= right.value;
    }
};

export const parseHideLabelNodes = (source: string): Node[] | null => {
    try {
        return new Parser(tokenize(source)).parseHideCall();
    } catch {
        return null;
    }
};

export const isHideDirective = (formula: string): boolean => parseHideLabelNodes(formula) !== null;

export const extractLinkSteps = (formula: string): number[] => {
    const steps: number[] = [];
    const re = /STEP\(\s*(\d+)\s*,/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(formula))) steps.push(Number(match[1]));
    return steps;
};

export const collectHiddenLabels = (
    defs: FormulaDef[],
    resolveHead: FieldResolver,
    resolveLink: LinkFieldResolver,
): Set<string> => {
    const hidden = new Set<string>();
    const valueDefs = defs.filter((d) => !isHideDirective(d.formula));
    const { evalNode } = createEvaluator(valueDefs, resolveHead, resolveLink);
    for (const def of defs) {
        const argNodes = parseHideLabelNodes(def.formula);
        if (!argNodes) continue;
        for (const node of argNodes) {
            try {
                const value = evalNode(node);
                if (value.type === 'text') hidden.add(value.value);
            } catch {}
        }
    }
    return hidden;
};

const createEvaluator = (defs: FormulaDef[], resolveHead: FieldResolver, resolveLink: LinkFieldResolver) => {
    const byLabel = new Map(defs.map((d) => [d.label, d]));
    const results = new Map<string, FormulaEvalResult>();
    const visiting = new Set<string>();
    let currentEnv = new Map<string, FormulaFieldValue>();

    const evalRef = (source: 'HEAD' | 'STEP', label: string, step?: number): FormulaFieldValue => {
        if (source === 'HEAD') {
            const field = resolveHead(label);
            if (!field) throw new FormulaSyntaxError(`Unknown field "${label}".`);
            return field;
        }

        if (step === undefined) {
            const formulaDef = byLabel.get(label);
            if (formulaDef) {
                const result = evalFormula(formulaDef);
                if (!result.ok) throw new FormulaSyntaxError(result.error);
                return result;
            }
        }

        const field = resolveLink(label, step);
        if (!field) throw new FormulaSyntaxError(`Unknown field "${label}".`);
        return field;
    };

    const evalColor = (node: Extract<Node, { kind: 'color' }>): FormulaFieldValue => {
        const value = evalNode(node.index);
        const themeColor = value.type === 'text' && [...THEME_TINTS.values()].includes(value.value);
        const color = themeColor ? value.value : STEP_COLOR_OPTIONS[toNumberValue(value, 'TINT()') - 1]?.value;
        if (!color) throw new FormulaSyntaxError(`Unknown color ${value.value}.`);
        if (!node.content) return { type: 'text', value: encodeColorBullet(color) };
        const content = evalNode(node.content);
        return { type: 'text', value: encodeColorText(color, String(content.value)) };
    };

    const evalNode = (node: Node): FormulaFieldValue => {
        switch (node.kind) {
            case 'number':
                return { type: 'number', value: node.value };
            case 'string':
                return { type: 'text', value: node.value };
            case 'ref': {
                const labelValue = evalNode(node.label);
                if (labelValue.type !== 'text') {
                    throw new FormulaSyntaxError(`${node.source}() requires a text field name.`);
                }
                const step = node.step ? toNumberValue(evalNode(node.step), 'STEP()') : undefined;
                return evalRef(node.source, labelValue.value, step);
            }
            case 'color':
                return evalColor(node);
            case 'binary':
                return applyOp(node.op, evalNode(node.left), evalNode(node.right));
            case 'compare':
                throw new FormulaSyntaxError('A comparison can only be used as a ternary condition.');
            case 'ternary': {
                if (node.condition.kind !== 'compare') {
                    throw new FormulaSyntaxError('A ternary condition must be a comparison.');
                }
                const condition = applyCompare(
                    node.condition.op,
                    evalNode(node.condition.left),
                    evalNode(node.condition.right),
                );
                return evalNode(condition ? node.whenTrue : node.whenFalse);
            }
            case 'var': {
                const value = currentEnv.get(node.name);
                if (!value) throw new FormulaSyntaxError(`Unknown variable "${node.name}".`);
                return value;
            }
            case 'let': {
                const value = evalNode(node.value);
                const hadPrevious = currentEnv.has(node.name);
                const previous = currentEnv.get(node.name);
                currentEnv.set(node.name, value);
                try {
                    return evalNode(node.body);
                } finally {
                    if (hadPrevious) currentEnv.set(node.name, previous!);
                    else currentEnv.delete(node.name);
                }
            }
        }
    };

    const evalFormula = (def: FormulaDef): FormulaEvalResult => {
        const cached = results.get(def.label);
        if (cached) return cached;

        if (visiting.has(def.label)) {
            const result: FormulaEvalResult = { ok: false, error: 'Circular dependency.' };
            results.set(def.label, result);
            return result;
        }

        visiting.add(def.label);
        const savedEnv = currentEnv;
        currentEnv = new Map();
        let result: FormulaEvalResult;
        try {
            const node = parseFormula(def.formula);
            const value = evalNode(node);
            result = { ok: true, ...value };
        } catch (e) {
            result = { ok: false, error: e instanceof Error ? e.message : 'Invalid formula.' };
        } finally {
            currentEnv = savedEnv;
        }
        visiting.delete(def.label);
        results.set(def.label, result);
        return result;
    };

    return { evalNode, evalFormula, results };
};

export function evaluateFormReference(
    value: string,
    resolveHead: FieldResolver,
    resolveLink: LinkFieldResolver,
): FormulaEvalResult | null {
    if (!/^\s*(HEAD|STEP)\s*\(/i.test(value)) return null;
    try {
        const node = parseFormula(value);
        if (node.kind !== 'ref') return { ok: false, error: 'Expected a HEAD or STEP reference.' };
        return { ok: true, ...createEvaluator([], resolveHead, resolveLink).evalNode(node) };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'Invalid form reference.' };
    }
}

export const evaluateFormulas = (
    defs: FormulaDef[],
    resolveHead: FieldResolver,
    resolveLink: LinkFieldResolver,
): Map<string, FormulaEvalResult> => {
    const { evalFormula, results } = createEvaluator(defs, resolveHead, resolveLink);
    for (const def of defs) evalFormula(def);
    return results;
};

export type TypeResolver = (label: string) => FormulaValueType | undefined;
export type LinkTypeResolver = (label: string, step?: number) => FormulaValueType | undefined;

const toPlaceholder = (type: FormulaValueType): FormulaFieldValue =>
    type === 'number' ? { type: 'number', value: 1 } : { type: 'text', value: '1' };

export const validateFormula = (
    def: FormulaDef,
    siblings: FormulaDef[],
    resolveHeadType: TypeResolver,
    resolveLinkType: LinkTypeResolver,
): string | null => {
    const resolveHead: FieldResolver = (label) => {
        const type = resolveHeadType(label);
        return type ? toPlaceholder(type) : undefined;
    };
    const resolveLink: LinkFieldResolver = (label, step) => {
        const type = resolveLinkType(label, step);
        return type ? toPlaceholder(type) : undefined;
    };

    const hideArgNodes = parseHideLabelNodes(def.formula);
    if (hideArgNodes) {
        const valueSiblings = siblings.filter((s) => !isHideDirective(s.formula));
        const columnLabels = new Set(valueSiblings.map((s) => s.label));
        const { evalNode } = createEvaluator(valueSiblings, resolveHead, resolveLink);
        for (const node of hideArgNodes) {
            try {
                const value = evalNode(node);
                if (value.type !== 'text') return 'HIDE() requires text field names.';
                if (columnLabels.has(value.value)) continue;
                if (resolveLinkType(value.value) !== undefined) continue;
                return `Unknown field "${value.value}".`;
            } catch (e) {
                return e instanceof Error ? e.message : 'Invalid formula.';
            }
        }
        return null;
    }

    const defs = [def, ...siblings.filter((s) => s.label !== def.label)].filter((d) => !isHideDirective(d.formula));
    const result = evaluateFormulas(defs, resolveHead, resolveLink).get(def.label);
    return result && !result.ok ? result.error : null;
};
