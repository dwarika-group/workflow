import { useEffect, useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import { Box, Button, CircularProgress, Typography } from '@mui/material';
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
}

const emptyNote = emptyNoteDocument();

export default function RichNoteContent({
    isOpen,
    content,
    setContent,
    alignment,
    setAlignment,
    handleBlur,
}: RichNoteContentProps) {
    const [local, setLocal] = useState<DocumentSource | null>(null);
    const [imported, setImported] = useState<DocumentSource | null>(null);
    const [failedSource, setFailedSource] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [initialAlignment] = useState(alignment);
    const { enqueue } = useToastContext();
    const warned = useRef(false);

    // Preserve the live editor document and selection across local draft updates.
    const savedDocument = useMemo(() => {
        if (local?.source === content) return local;
        if (!content) return { document: emptyNote, alignment: initialAlignment };
        const note = readNoteEnvelope(content);
        return note && { document: note.content, alignment: note.alignment };
    }, [content, initialAlignment, local]);

    useEffect(() => {
        if (savedDocument) return;
        let cancelled = false;
        void import('./legacyNote')
            .then(({ importLegacyNote }) => importLegacyNote(content))
            .then((document) => {
                if (!cancelled) setImported({ source: content, document, alignment: initialAlignment });
            })
            .catch(() => {
                if (!cancelled) setFailedSource(content);
            });
        return () => {
            cancelled = true;
        };
    }, [content, savedDocument, initialAlignment, attempt]);

    const note = savedDocument ?? (imported?.source === content ? imported : null);
    if (!note) {
        return (
            <Box sx={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', p: 1.5 }}>
                {failedSource === content ? (
                    <Button
                        onClick={() => {
                            setFailedSource(null);
                            setAttempt((previous) => previous + 1);
                        }}
                    >
                        Retry opening note
                    </Button>
                ) : (
                    <CircularProgress size={22} aria-label="Opening note" />
                )}
            </Box>
        );
    }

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
