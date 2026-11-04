import { useState, useRef, useEffect, useCallback } from 'react';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useAuthContext } from 'providers/AuthProvider';
import { useChangedElsewhereNotice, useMarkdownEditor } from 'components';
import { WRAP_MAP, getLinePrefix, getBullet, isNoteConflict } from './NoteDrawerLayout.model';
import { NoteService } from 'services/NoteService';

export function useNoteDrawerViewModel() {
    const { user } = useAuthContext();
    const scoped = useScopedStorage();
    const [loadedFor, setLoadedFor] = useState(scoped);
    const [noteValue, setNoteValue] = useState(() => scoped.get(ScopedKey.drawer.note.text, user?.note ?? ''));
    const [alignment, setAlignment] = useState(() => scoped.get(ScopedKey.drawer.note.alignment, 'right'));

    if (loadedFor !== scoped) {
        setLoadedFor(scoped);
        setNoteValue(scoped.get(ScopedKey.drawer.note.text, user?.note ?? ''));
        setAlignment(scoped.get(ScopedKey.drawer.note.alignment, 'right'));
    }

    const prevUserIdRef = useRef<string | undefined>(user?.id);
    useEffect(() => {
        if (user?.id !== prevUserIdRef.current) {
            prevUserIdRef.current = user?.id;
            const next = user?.note ?? '';
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setNoteValue(next);
            scoped.set(ScopedKey.drawer.note.text, next);
        }
    }, [user?.id, user?.note, scoped]);

    const notifyChangedElsewhere = useChangedElsewhereNotice();
    const editorStateRef = useRef({ content: '', focused: false });
    const lastSavedRef = useRef<string | null>(null);

    const applyIncomingNote = useCallback(
        (content: string) => {
            const { content: editing, focused } = editorStateRef.current;
            if (isNoteConflict({ incoming: content, editing, lastSaved: lastSavedRef.current, focused })) {
                notifyChangedElsewhere();
            }
            setNoteValue(content);
            scoped.set(ScopedKey.drawer.note.text, content);
        },
        [scoped, notifyChangedElsewhere],
    );

    useSocketEvents(
        {
            'employees:note:modify': ({ content }) => applyIncomingNote(content),
        },
        [applyIncomingNote],
    );

    const reconnectTick = useSocketReconnectTick();
    const catchUpPendingRef = useRef(false);
    useEffect(() => {
        if (reconnectTick > 0) catchUpPendingRef.current = true;
    }, [reconnectTick]);

    const sessionNote = user?.note;
    useEffect(() => {
        if (!catchUpPendingRef.current || sessionNote === undefined) return;
        catchUpPendingRef.current = false;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        applyIncomingNote(sessionNote);
    }, [sessionNote, applyIncomingNote]);

    const { content, setContent, focused, textareaRef, handleFocus, handleBlur, focusTextarea } = useMarkdownEditor({
        value: noteValue,
        onSave: (value) => {
            lastSavedRef.current = value;
            scoped.set(ScopedKey.drawer.note.text, value);
            NoteService.saveNote(value);
        },
    });

    useEffect(() => {
        editorStateRef.current = { content, focused };
    }, [content, focused]);

    const handleAlignmentChange = (value: string) => {
        setAlignment(value);
        scoped.set(ScopedKey.drawer.note.alignment, value);
    };

    const selRef = useRef({ start: 0, end: 0 });

    const saveSelection = () => {
        const ta = textareaRef.current;
        if (ta) selRef.current = { start: ta.selectionStart, end: ta.selectionEnd };
    };

    const applyFormat = (fmt: string) => {
        const ta = textareaRef.current;
        if (!ta) return;
        const { start, end } = selRef.current;
        const wrap = WRAP_MAP[fmt];
        if (!wrap) return;
        const [pre, suf] = wrap;
        const selected = content.substring(start, end);
        const wrappedInside =
            selected.length >= pre.length + suf.length && selected.startsWith(pre) && selected.endsWith(suf);
        const wrappedOutside =
            start >= pre.length &&
            content.substring(start - pre.length, start) === pre &&
            content.substring(end, end + suf.length) === suf;
        if (wrappedInside) {
            const unwrapped = selected.slice(pre.length, selected.length - suf.length);
            setContent(content.substring(0, start) + unwrapped + content.substring(end));
            setTimeout(() => {
                ta.focus();
                ta.setSelectionRange(start, start + unwrapped.length);
            }, 0);
        } else if (wrappedOutside) {
            setContent(content.substring(0, start - pre.length) + selected + content.substring(end + suf.length));
            setTimeout(() => {
                ta.focus();
                ta.setSelectionRange(start - pre.length, start - pre.length + selected.length);
            }, 0);
        } else {
            setContent(content.substring(0, start) + pre + selected + suf + content.substring(end));
            setTimeout(() => {
                ta.focus();
                ta.setSelectionRange(start + pre.length, end + pre.length);
            }, 0);
        }
    };

    const applyLineFormat = (prefix: string) => {
        const ta = textareaRef.current;
        if (!ta) return;
        const { start, end } = selRef.current;
        const lineStart = content.lastIndexOf('\n', start - 1) + 1;
        const nextNl = content.indexOf('\n', end);
        const lineEnd = nextNl === -1 ? content.length : nextNl;
        const lines = content.substring(lineStart, lineEnd).split('\n');
        const allSame = lines.every((line) => line.startsWith(prefix));
        const newLines = allSame
            ? lines.map((line) => line.slice(prefix.length))
            : lines.map((line) => {
                  const cur = getLinePrefix(line);
                  return prefix + (cur ? line.slice(cur.length) : line);
              });
        const newBlock = newLines.join('\n');
        setContent(content.substring(0, lineStart) + newBlock + content.substring(lineEnd));
        setTimeout(() => {
            ta.focus();
            ta.setSelectionRange(lineStart, lineStart + newBlock.length);
        }, 0);
    };

    const insertBullet = (newPrefix: string) => {
        const ta = textareaRef.current;
        if (!ta) return;
        const { start, end } = selRef.current;
        const isNewOl = /^\d+\. $/.test(newPrefix);
        const lineStart = content.lastIndexOf('\n', start - 1) + 1;
        const nextNl = content.indexOf('\n', end);
        const lineEnd = nextNl === -1 ? content.length : nextNl;
        const lines = content.substring(lineStart, lineEnd).split('\n');
        const infos = lines.map(getBullet);
        const allSame = infos.every((info) => info && (isNewOl ? info.isOl : !info.isOl && info.prefix === newPrefix));
        const newLines = allSame
            ? lines.map((line, i) => {
                  const info = infos[i];
                  return info ? line.slice(info.prefix.length) : line;
              })
            : lines.map((line, i) => {
                  const info = infos[i];
                  const stripped = info ? line.slice(info.prefix.length) : line;
                  return (isNewOl ? `${i + 1}. ` : newPrefix) + stripped;
              });
        const newBlock = newLines.join('\n');
        setContent(content.substring(0, lineStart) + newBlock + content.substring(lineEnd));
        setTimeout(() => {
            ta.focus();
            ta.setSelectionRange(lineStart, lineStart + newBlock.length);
        }, 0);
    };

    const INDENT_UNIT = '  ';

    const indentLines = () => {
        const ta = textareaRef.current;
        if (!ta) return;
        const { start, end } = selRef.current;
        const lineStart = content.lastIndexOf('\n', start - 1) + 1;
        const nextNl = content.indexOf('\n', end);
        const lineEnd = nextNl === -1 ? content.length : nextNl;
        const lines = content.substring(lineStart, lineEnd).split('\n');
        const newBlock = lines.map((line) => INDENT_UNIT + line).join('\n');
        setContent(content.substring(0, lineStart) + newBlock + content.substring(lineEnd));
        setTimeout(() => {
            ta.focus();
            ta.setSelectionRange(lineStart, lineStart + newBlock.length);
        }, 0);
    };

    const outdentLines = () => {
        const ta = textareaRef.current;
        if (!ta) return;
        const { start, end } = selRef.current;
        const lineStart = content.lastIndexOf('\n', start - 1) + 1;
        const nextNl = content.indexOf('\n', end);
        const lineEnd = nextNl === -1 ? content.length : nextNl;
        const lines = content.substring(lineStart, lineEnd).split('\n');
        const newBlock = lines
            .map((line) =>
                line.startsWith(INDENT_UNIT)
                    ? line.slice(INDENT_UNIT.length)
                    : line.startsWith(' ')
                      ? line.slice(1)
                      : line,
            )
            .join('\n');
        setContent(content.substring(0, lineStart) + newBlock + content.substring(lineEnd));
        setTimeout(() => {
            ta.focus();
            ta.setSelectionRange(lineStart, lineStart + newBlock.length);
        }, 0);
    };

    const insertTable = () => {
        const ta = textareaRef.current;
        if (!ta) return;
        const { start, end } = selRef.current;
        const selected = content.substring(start, end).trim();
        let rows: string[][];
        if (!selected) {
            rows = [
                ['Header 1', 'Header 2', 'Header 3'],
                ['Cell', 'Cell', 'Cell'],
                ['Cell', 'Cell', 'Cell'],
            ];
        } else {
            const lines = selected
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
            const delim = lines.some((l) => l.includes('\t'))
                ? '\t'
                : lines.some((l) => l.includes(','))
                  ? ','
                  : lines.some((l) => l.includes('|'))
                    ? '|'
                    : null;
            if (delim === '|') {
                rows = lines
                    .map((line) => line.split('|').map((c) => c.trim()))
                    .map((row) => {
                        if (row[0] === '') row = row.slice(1);
                        if (row[row.length - 1] === '') row = row.slice(0, -1);
                        return row;
                    })
                    .filter((row) => !row.every((cell) => /^[-:]+$/.test(cell)));
            } else if (delim) {
                rows = lines.map((line) => line.split(delim).map((c) => c.trim()));
            } else {
                rows = lines.map((line) => [line]);
            }
        }
        const maxCols = Math.max(...rows.map((r) => r.length));
        rows = rows.map((row) => [...row, ...Array(maxCols - row.length).fill('')]);
        const body = rows
            .slice(1)
            .map((row) => `| ${row.join(' | ')} |`)
            .join('\n');
        const table = [
            `| ${rows[0].join(' | ')} |`,
            `| ${rows[0].map(() => '---').join(' | ')} |`,
            ...(body ? [body] : []),
        ].join('\n');
        const before = content.substring(0, start);
        const after = content.substring(end);
        const ins =
            `${before.length > 0 && !before.endsWith('\n') ? '\n' : ''}` +
            table +
            `${after.length > 0 && !after.startsWith('\n') ? '\n' : ''}`;
        setContent(before + ins + after);
        setTimeout(() => {
            ta.focus();
            ta.setSelectionRange(start + ins.length, start + ins.length);
        }, 0);
    };

    const insertDivider = () => {
        const ta = textareaRef.current;
        if (!ta) return;
        const { start } = selRef.current;
        const before = content.substring(0, start);
        const after = content.substring(start);
        const ins =
            `${before.length > 0 && !before.endsWith('\n') ? '\n' : ''}` +
            `---` +
            `${after.length > 0 && !after.startsWith('\n') ? '\n' : ''}`;
        setContent(before + ins + after);
        const newPos = start + ins.length;
        setTimeout(() => {
            ta.focus();
            ta.setSelectionRange(newPos, newPos);
        }, 0);
    };

    return {
        content,
        setContent,
        focused,
        alignment,
        textareaRef,
        handleAlignmentChange,
        handleFocus,
        handleBlur,
        focusTextarea,
        saveSelection,
        applyFormat,
        applyLineFormat,
        insertBullet,
        insertTable,
        insertDivider,
        indentLines,
        outdentLines,
    };
}
