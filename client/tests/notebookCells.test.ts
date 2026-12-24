import { describe, expect, it } from 'vitest';
import { parseNotebook } from 'components/Dialog/PreviewDialog/viewers/notebookCells';

const escape = String.fromCharCode(27);

describe('parseNotebook', () => {
    it('reads markdown, code and outputs', () => {
        const notebook = parseNotebook(
            JSON.stringify({
                metadata: { language_info: { name: 'Python' } },
                cells: [
                    { cell_type: 'markdown', source: ['# Title\n', 'Intro'] },
                    {
                        cell_type: 'code',
                        execution_count: 3,
                        source: 'print(1)',
                        outputs: [
                            { output_type: 'stream', name: 'stdout', text: ['1\n'] },
                            { output_type: 'execute_result', data: { 'text/plain': ['42'] } },
                            { output_type: 'display_data', data: { 'image/png': 'iVBO\nRw==', 'text/plain': 'fig' } },
                            {
                                output_type: 'error',
                                ename: 'E',
                                evalue: 'v',
                                traceback: [`${escape}[31mBoom${escape}[0m`],
                            },
                            { output_type: 'display_data', data: { 'text/html': '<b>x</b>' } },
                        ],
                    },
                    { cell_type: 'raw', source: 'raw text' },
                    { cell_type: 'unknown' },
                ],
            }),
        );
        expect(notebook?.language).toBe('python');
        expect(notebook?.cells).toEqual([
            { kind: 'markdown', source: '# Title\nIntro' },
            {
                kind: 'code',
                source: 'print(1)',
                count: 3,
                outputs: [
                    { kind: 'text', text: '1\n', error: false },
                    { kind: 'text', text: '42' },
                    { kind: 'image', src: 'data:image/png;base64,iVBORw==' },
                    { kind: 'text', text: 'Boom\n', error: true },
                ],
            },
            { kind: 'raw', source: 'raw text' },
        ]);
    });

    it('refuses files that are not notebooks', () => {
        expect(parseNotebook('not json')).toBeNull();
        expect(parseNotebook('{"cells": 3}')).toBeNull();
        expect(parseNotebook('{"cells": []}')).toEqual({ language: 'python', cells: [] });
    });
});
