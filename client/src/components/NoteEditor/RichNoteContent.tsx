import { useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import { Typography } from '@mui/material';
import { useToastContext } from 'providers/ToastProvider';
import NoteEditor from './NoteEditor';
import { emptyNoteDocument, NOTE_MAX_LENGTH, readNoteEnvelope, serializeNote } from './noteDocument';
import type { NoteAlignment } from './noteDocument';

interface DocumentSource {
    source: string;
    document: JSONContent;
    alignment: NoteAlignment;
}

interface RichNoteContentProps {
    isOpen: boolean;
    content: string;
    setContent: (value: string) => void;
    alignment: NoteAlignment;
    setAlignment: (alignment: NoteAlignment) => void;
    handleBlur: () => void;
    focusRequested: boolean;
    onFocusHandled: () => void;
}

const emptyNote = emptyNoteDocument();

export default function RichNoteContent({
    isOpen,
    content,
    setContent,
    alignment,
    setAlignment,
    handleBlur,
    focusRequested,
    onFocusHandled,
}: RichNoteContentProps) {
    const [local, setLocal] = useState<DocumentSource | null>(null);
    const [initialAlignment] = useState(alignment);
    const { enqueue } = useToastContext();
    const warned = useRef(false);

    const note = useMemo(() => {
        if (local?.source === content) return local;
        const saved = content ? readNoteEnvelope(content) : null;
        return saved
            ? { document: saved.content, alignment: saved.alignment }
            : { document: emptyNote, alignment: initialAlignment };
    }, [content, initialAlignment, local]);

    const change = (next: JSONContent) => {
        const raw = serializeNote(next, note.alignment);
        if (raw.length <= NOTE_MAX_LENGTH) warned.current = false;
        setLocal({ source: raw, document: next, alignment: note.alignment });
        setContent(raw);
    };

    return (
        <>
            {content.length > NOTE_MAX_LENGTH && (
                <Typography variant="caption" sx={{ px: 1.5, py: 0.5 }}>
                    Saved on this device. Shorten the note to sync it.
                </Typography>
            )}
            <NoteEditor
                isOpen={isOpen}
                value={note.document}
                alignment={alignment}
                documentAlignment={note.alignment}
                onAlignmentChange={setAlignment}
                onBlur={handleBlur}
                focusRequested={focusRequested}
                onFocusHandled={onFocusHandled}
                onChange={change}
                canChange={(next) => serializeNote(next, note.alignment).length <= NOTE_MAX_LENGTH}
                onTableLimitReached={() => {
                    enqueue({
                        message: 'A table can have up to 10 rows plus the header, and 5 columns.',
                        immediate: true,
                    });
                }}
                onLimitReached={() => {
                    if (warned.current) return;
                    warned.current = true;
                    enqueue({
                        message: 'This note has reached its size limit. Shorten it before adding more content.',
                        immediate: true,
                    });
                }}
            />
        </>
    );
}
