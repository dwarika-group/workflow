export { MARKDOWN_SANITIZE_SCHEMA } from './markdownPipeline';

const LIST_PATTERNS: { regex: RegExp; next: (m: RegExpMatchArray) => string }[] = [
    { regex: /^(\s*)\* /, next: (m) => `${m[1]}* ` },
    { regex: /^(\s*)- \[[ x]\] /, next: (m) => `${m[1]}- [ ] ` },
    { regex: /^(\s*)- /, next: (m) => `${m[1]}- ` },
    { regex: /^(\s*)(\d+)\. /, next: (m) => `${m[1]}${+m[2] + 1}. ` },
];

export function continueList(text: string, cursor: number): { value: string; cursor: number } | null {
    const lineStart = text.lastIndexOf('\n', cursor - 1) + 1;
    const currentLine = text.substring(lineStart, cursor);
    for (const { regex, next } of LIST_PATTERNS) {
        const m = currentLine.match(regex);
        if (!m) continue;
        if (currentLine.length <= m[0].length) {
            return { value: text.substring(0, lineStart) + '\n' + text.substring(cursor), cursor: lineStart + 1 };
        }
        const prefix = next(m);
        return {
            value: text.substring(0, cursor) + '\n' + prefix + text.substring(cursor),
            cursor: cursor + 1 + prefix.length,
        };
    }
    return null;
}

export const markdownSx = {
    p: 1.5,
    minHeight: '100%',
    overflow: 'hidden',
    fontFamily: 'inherit',
    fontSize: '0.875rem',
    lineHeight: 1.7,
    cursor: 'text',
    '& p': { mt: 0, mb: 0.5 },
    '& ul, & ol': { paddingInlineStart: '20px', mt: 0, mb: 0.5 },
    '& li': { mb: 0.25 },
    '& li:has(> .MuiCheckbox-root)': {
        display: 'flex',
        alignItems: 'center',
        listStyle: 'none',
        marginInlineStart: '-20px',
        paddingInlineStart: 0,
    },
    '& h1': { fontSize: '1.6em', mt: 1, mb: 0.5, fontWeight: 700 },
    '& h2': { fontSize: '1.3em', mt: 1, mb: 0.5, fontWeight: 700 },
    '& h3': { fontSize: '1.1em', mt: 1, mb: 0.5, fontWeight: 700 },
    '& h4': { fontSize: '1em', mt: 1, mb: 0.5, fontWeight: 700 },
    '& h5': { fontSize: '0.9em', mt: 1, mb: 0.5, fontWeight: 700 },
    '& h6': { fontSize: '0.8em', mt: 1, mb: 0.5, fontWeight: 700 },
    '& hr': { border: 'none', borderTop: '1px solid', borderColor: 'divider', my: 1.5 },
    '& code': {
        fontFamily: 'monospace',
        fontSize: '0.8em',
        bgcolor: 'action.hover',
        px: 0.5,
        borderRadius: 0.5,
    },
    '& pre': {
        bgcolor: 'action.hover',
        p: 1,
        borderRadius: 1,
        overflow: 'hidden',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        mb: 0.5,
    },
    '& pre code': { bgcolor: 'transparent', px: 0 },
    '& blockquote': {
        position: 'relative',
        paddingInlineStart: '12px',
        marginInlineStart: 0,
        color: 'text.secondary',
        mb: 0.5,
    },
    '& blockquote::before': {
        content: '""',
        position: 'absolute',
        insetInlineStart: 0,
        top: 0,
        bottom: 0,
        width: '3px',
        bgcolor: 'divider',
        borderRadius: '2px',
    },
    '& a': { color: 'primary.main', textDecoration: 'underline' },
    '& mark': { bgcolor: 'primary.main', color: 'primary.contrastText', px: 0.25, borderRadius: '2px' },
    '& th, & td': {
        borderInlineEnd: '1px solid',
        borderBottom: '1px solid',
        borderColor: 'divider',
        px: 1,
        py: 0.5,
        overflow: 'hidden',
    },
    '& th:last-child, & td:last-child': { borderInlineEnd: 0 },
    '& tbody tr:last-child td': { borderBottom: 0 },
    '& th': { bgcolor: 'action.hover' },
} as const;
