export const NOTEBOOK_PREVIEW_MAX = 20 * 1024 * 1024;

export type NotebookOutput =
    | { kind: 'text'; text: string; error?: boolean }
    | { kind: 'image'; src: string }
    | { kind: 'markdown'; text: string };

export type NotebookCell =
    | { kind: 'markdown'; source: string }
    | { kind: 'raw'; source: string }
    | { kind: 'code'; source: string; count: number | null; outputs: NotebookOutput[] };

export interface Notebook {
    language: string;
    cells: NotebookCell[];
}

type Json = Record<string, unknown>;

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, 'g');
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const;

const isObject = (value: unknown): value is Json =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const joinSource = (value: unknown): string =>
    Array.isArray(value)
        ? value.filter((part) => typeof part === 'string').join('')
        : typeof value === 'string'
          ? value
          : '';

const outputOf = (output: unknown): NotebookOutput | null => {
    if (!isObject(output)) return null;
    if (output.output_type === 'stream')
        return { kind: 'text', text: joinSource(output.text), error: output.name === 'stderr' };
    if (output.output_type === 'error') {
        const traceback = Array.isArray(output.traceback)
            ? joinSource(output.traceback.map((line) => `${line}\n`))
            : '';
        const text = traceback || `${String(output.ename ?? 'Error')}: ${String(output.evalue ?? '')}`;
        return { kind: 'text', text: text.replace(ANSI, ''), error: true };
    }
    if (!isObject(output.data)) return null;
    const data = output.data;
    const image = IMAGE_TYPES.find((type) => typeof data[type] === 'string' || Array.isArray(data[type]));
    if (image) return { kind: 'image', src: `data:${image};base64,${joinSource(data[image]).replace(/\s/g, '')}` };
    if (data['text/markdown'] !== undefined) return { kind: 'markdown', text: joinSource(data['text/markdown']) };
    if (data['text/plain'] !== undefined)
        return { kind: 'text', text: joinSource(data['text/plain']).replace(ANSI, '') };
    return null;
};

const cellOf = (cell: unknown): NotebookCell | null => {
    if (!isObject(cell)) return null;
    const source = joinSource(cell.source);
    if (cell.cell_type === 'markdown') return { kind: 'markdown', source };
    if (cell.cell_type === 'raw') return { kind: 'raw', source };
    if (cell.cell_type !== 'code') return null;
    const outputs = Array.isArray(cell.outputs) ? cell.outputs.map(outputOf).filter((item) => item !== null) : [];
    const count = typeof cell.execution_count === 'number' ? cell.execution_count : null;
    return { kind: 'code', source, count, outputs };
};

export function parseNotebook(text: string): Notebook | null {
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return null;
    }
    if (!isObject(parsed) || !Array.isArray(parsed.cells)) return null;
    const metadata = isObject(parsed.metadata) ? parsed.metadata : {};
    const info = isObject(metadata.language_info) ? metadata.language_info : {};
    const kernel = isObject(metadata.kernelspec) ? metadata.kernelspec : {};
    const language = String(info.name ?? kernel.language ?? 'python').toLowerCase();
    return { language, cells: parsed.cells.map(cellOf).filter((cell) => cell !== null) };
}
