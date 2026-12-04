import { describe, expect, it } from 'vitest';
import { evaluateFormulas, splitColorSegments, validateFormula } from 'utils/formula';
import type { FormulaFieldValue } from 'utils/formula';

const PENDING = 'X = HEAD("Total Qty") - STEP("Received Qty") & TINT(X > 0 ? 22 : 96) + " " + X';

const run = (formula: string, total: number, received: number) =>
    evaluateFormulas(
        [{ label: 'Result', formula }],
        (label): FormulaFieldValue | undefined =>
            label === 'Total Qty' ? { type: 'number', value: total } : undefined,
        (label): FormulaFieldValue | undefined =>
            label === 'Received Qty' ? { type: 'number', value: received } : undefined,
    ).get('Result');

const numberField = (label: string) => (label === 'Total Qty' || label === 'Received Qty' ? 'number' : undefined);
const validate = (formula: string) => validateFormula({ label: 'Result', formula }, [], numberField, numberField);

type Fields = Record<string, number | string>;

const toValue = (value: number | string | undefined): FormulaFieldValue | undefined =>
    value === undefined ? undefined : typeof value === 'number' ? { type: 'number', value } : { type: 'text', value };

const runColumns = (
    columns: { label: string; formula: string }[],
    head: Fields,
    link: Fields,
    otherSteps: Record<number, Fields> = {},
) =>
    evaluateFormulas(
        columns,
        (label) => toValue(head[label]),
        (label, step) => toValue(step === undefined ? link[label] : otherSteps[step]?.[label]),
    );

const show = (formula: string, head: Fields, link: Fields, otherSteps: Record<number, Fields> = {}) =>
    runColumns([{ label: 'Result', formula }], head, link, otherSteps).get('Result');

const text = (value: string) => ({ ok: true, type: 'text', value });
const number = (value: number) => ({ ok: true, type: 'number', value });

describe('formula variables and statements', () => {
    it('accepts the guidebooks example', () => {
        expect(validate(PENDING)).toBeNull();
    });

    it('stores a value in a variable and reuses it in the last statement', () => {
        expect(run(PENDING, 100, 40)).toEqual(run('TINT(22) + " " + 60', 100, 40));
        expect(run(PENDING, 100, 100)).toEqual(run('TINT(96) + " " + 0', 100, 100));
    });

    it.each([
        ['TINT(TINT.E, "Urgent")', 'error.main', 'Urgent'],
        ['TINT(HEAD("Total Qty") > 0 ? TINT.W : TINT.S)', 'warning.main', '●'],
        ['TINT.S("Complete")', 'success.main', 'Complete'],
    ])('uses the active theme palette for %s', (formula, color, text) => {
        expect(validate(formula)).toBeNull();
        const result = run(formula, 100, 40);
        expect(result).toMatchObject({ ok: true, type: 'text' });
        if (result?.ok && result.type === 'text') {
            expect(splitColorSegments(result.value)).toEqual([{ color, text }]);
        }
    });

    it('chains several variables', () => {
        const formula =
            'Got = STEP("Received Qty") & Left = HEAD("Total Qty") - Got & Left > 0 ? Left + " left" : "Done"';
        expect(run(formula, 100, 30)).toEqual({ ok: true, type: 'text', value: '70 left' });
        expect(run(formula, 100, 100)).toEqual({ ok: true, type: 'text', value: 'Done' });
    });

    it('needs a final statement after the last &', () => {
        expect(validate('X = HEAD("Total Qty") &')).toBe('Unexpected end token.');
    });

    it('keeps a variable inside its own formula', () => {
        const results = evaluateFormulas(
            [
                { label: 'A', formula: 'X = 5 & X' },
                { label: 'B', formula: 'X' },
            ],
            () => undefined,
            () => undefined,
        );
        expect(results.get('A')).toEqual({ ok: true, type: 'number', value: 5 });
        expect(results.get('B')).toEqual({ ok: false, error: 'Unknown variable "X".' });
    });
});

describe('guidebooks formula examples', () => {
    const order = { 'Total Qty': 100, Priority: 'High' };

    it('works out the quantity still to come', () => {
        expect(show('HEAD("Total Qty") - STEP("Received Qty")', order, { 'Received Qty': 30 })).toEqual(number(70));
    });

    it('turns a number into a status word', () => {
        const formula = 'HEAD("Total Qty") - STEP("Received Qty") > 0 ? "Pending" : "Completed"';
        expect(show(formula, order, { 'Received Qty': 30 })).toEqual(text('Pending'));
        expect(show(formula, order, { 'Received Qty': 100 })).toEqual(text('Completed'));
    });

    it('shows received out of total', () => {
        expect(show('STEP("Received Qty") + " / " + HEAD("Total Qty")', order, { 'Received Qty': 30 })).toEqual(
            text('30 / 100'),
        );
    });

    it('shows a percentage without rounding', () => {
        const formula = 'STEP("Received Qty") * 100 / HEAD("Total Qty") + "%"';
        expect(show(formula, order, { 'Received Qty': 30 })).toEqual(text('30%'));
        expect(show(formula, { 'Total Qty': 3 }, { 'Received Qty': 1 })).toEqual(text('33.333333333333336%'));
        expect(show(formula, { 'Total Qty': 0 }, { 'Received Qty': 1 })).toEqual({
            ok: false,
            error: 'Division by zero.',
        });
    });

    it('colors the status', () => {
        const formula =
            'Left = HEAD("Total Qty") - STEP("Received Qty") & Left > 0 ? TINT(22, Left + " pending") : TINT(96, "Completed")';
        expect(show(formula, order, { 'Received Qty': 30 })).toEqual(
            show('TINT(22, "70 pending")', order, { 'Received Qty': 30 }),
        );
        expect(show(formula, order, { 'Received Qty': 100 })).toEqual(
            show('TINT(96, "Completed")', order, { 'Received Qty': 100 }),
        );
    });

    it('compares text', () => {
        const formula = 'HEAD("Priority") == "High" ? TINT(22, "Urgent") : "Normal"';
        expect(show(formula, order, {})).toEqual(show('TINT(22, "Urgent")', order, {}));
        expect(show(formula, { Priority: 'Low' }, {})).toEqual(text('Normal'));
    });

    it('reads another link step', () => {
        expect(
            show(
                'STEP("Received Qty") - STEP(4, "Packed Qty")',
                order,
                { 'Received Qty': 30 },
                { 4: { 'Packed Qty': 12 } },
            ),
        ).toEqual(number(18));
    });

    it('builds on another computed column', () => {
        const results = runColumns(
            [
                { label: 'Left', formula: 'HEAD("Total Qty") - STEP("Received Qty")' },
                { label: 'Status', formula: 'STEP("Left") > 0 ? "Pending" : "Completed"' },
            ],
            order,
            { 'Received Qty': 30 },
        );
        expect(results.get('Left')).toEqual(number(70));
        expect(results.get('Status')).toEqual(text('Pending'));
    });

    it('shows a dash when a source field is blank', () => {
        expect(show('HEAD("Total Qty") - STEP("Received Qty")', order, {})).toEqual({
            ok: false,
            error: 'Unknown field "Received Qty".',
        });
    });

    it('passes live validation', () => {
        const headType = (label: string) =>
            label === 'Total Qty' ? 'number' : label === 'Priority' ? 'text' : undefined;
        const linkType = (label: string, step?: number) =>
            step === undefined
                ? label === 'Received Qty'
                    ? 'number'
                    : undefined
                : step === 4 && label === 'Packed Qty'
                  ? 'number'
                  : undefined;
        const left = { label: 'Left', formula: 'HEAD("Total Qty") - STEP("Received Qty")' };
        const examples = [
            left.formula,
            'HEAD("Total Qty") - STEP("Received Qty") > 0 ? "Pending" : "Completed"',
            'STEP("Received Qty") + " / " + HEAD("Total Qty")',
            'STEP("Received Qty") * 100 / HEAD("Total Qty") + "%"',
            'Left = HEAD("Total Qty") - STEP("Received Qty") & Left > 0 ? TINT(22, Left + " pending") : TINT(96, "Completed")',
            'HEAD("Priority") == "High" ? TINT(22, "Urgent") : "Normal"',
            'STEP("Received Qty") - STEP(4, "Packed Qty")',
            'HIDE("Received Qty")',
        ];
        for (const formula of examples) {
            expect(validateFormula({ label: 'Result', formula }, [], headType, linkType), formula).toBeNull();
        }
        expect(
            validateFormula(
                { label: 'Status', formula: 'STEP("Left") > 0 ? "Pending" : "Completed"' },
                [left],
                headType,
                linkType,
            ),
        ).toBeNull();
    });
});
