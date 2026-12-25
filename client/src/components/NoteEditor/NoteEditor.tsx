import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { createDocument, Extension } from '@tiptap/core';
import type { JSONContent } from '@tiptap/core';
import { EditorState, Plugin, Selection, TextSelection } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import type { Slice } from '@tiptap/pm/model';
import OpenInNewIcon from '@mui/icons-material/OpenInNewTwoTone';
import { Box, Divider, IconButton, InputAdornment, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/AddTwoTone';
import RemoveIcon from '@mui/icons-material/RemoveTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteOutlineTwoTone';
import { ContentDialog, FieldValidity } from 'components/Dialog/ContentDialog';
import { DESKTOP_BREAKPOINT } from 'hooks/useResponsive';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { TooltipButton } from 'components/TooltipButton/TooltipButton';
import { OptionMenu } from 'components/OptionMenu';
import type { OptionMenuItem } from 'components/OptionMenu';
import {
    alignCurrentNoteBlock,
    hideFileDropCursor,
    refuseFileDrop,
    alignNewNoteBlocks,
    countOversizedTableRowsAndColumns,
    countUnsupportedNoteListBlocks,
    continueOrderedNoteLists,
    fitPastedListBlocks,
    noteContentForEditing,
    normalizeNoteLink,
    noteEditorSx,
    readNoteTableSelection,
    tableFromNoteSelection,
} from './NoteEditor.model';
import type { NoteAlignment } from './NoteEditor.model';
import { noteExtensions } from './noteExtensions';
import { NOTE_TOOLBAR, readNoteSelection, readNoteTraits } from './noteTraits';
import type { NoteTrait, NoteTraitActions } from './noteTraits';
import { syncNoteTaskStrike } from './NoteTaskItem.model';
import { hasPastedAlignment, pastedMarkdownSlice } from './noteMarkdown';

export interface NoteEditorProps {
    isOpen: boolean;
    value: JSONContent;
    onChange: (document: JSONContent) => void;
    onBlur: () => void;
    focusRequested?: boolean;
    onFocusHandled?: () => void;
    alignment: NoteAlignment;
    documentAlignment: NoteAlignment;
    onAlignmentChange: (alignment: NoteAlignment) => void;
    canChange?: (document: JSONContent) => boolean;
    onLimitReached?: () => void;
    onTableLimitReached?: () => void;
}

const toolbarRowSx = { display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', px: 0.5, py: 0.25 } as const;
const toolbarButtonSx = { borderRadius: '50%', m: 0.5, width: 30, height: 30 } as const;
const toolbarTextSx = { ...toolbarButtonSx, fontSize: '0.65rem', fontWeight: 800, fontFamily: 'inherit' } as const;

export default function NoteEditor(props: NoteEditorProps) {
    const callbacks = useRef(props);
    useEffect(() => {
        callbacks.current = props;
    }, [props]);
    const lastEmitted = useRef('');
    const enterAlignment = useRef<NoteAlignment | null>(null);
    const firstBlock = props.value.content?.[0];
    const empty =
        !firstBlock ||
        (props.value.content?.length === 1 &&
            firstBlock.type === 'paragraph' &&
            !firstBlock.content?.length &&
            !firstBlock.attrs?.indent);
    const [editing, setEditing] = useState(false);
    const editorBoundary = useRef<HTMLDivElement>(null);
    const [tableMenuAnchor, setTableMenuAnchor] = useState<HTMLElement | null>(null);

    const [linkTarget, setLinkTarget] = useState<EditorState['doc'] | null>(null);
    const [linkValue, setLinkValue] = useState('');

    if (!props.isOpen && (tableMenuAnchor || linkTarget)) {
        setTableMenuAnchor(null);
        setLinkTarget(null);
    }

    const takeEnterAlignment = () => {
        const alignment = enterAlignment.current;
        enterAlignment.current = null;
        return alignment;
    };

    const extensions = useMemo(
        () => [
            ...noteExtensions(),
            // eslint-disable-next-line react-hooks/refs
            Extension.create({
                name: 'noteLimit',
                addProseMirrorPlugins() {
                    return [
                        new Plugin({ appendTransaction: syncNoteTaskStrike }),
                        new Plugin({
                            appendTransaction: (transactions, previous, state) =>
                                continueOrderedNoteLists(transactions, previous, state) ??
                                alignNewNoteBlocks(
                                    transactions,
                                    state,
                                    takeEnterAlignment() ?? callbacks.current.alignment,
                                    previous,
                                    hasPastedAlignment,
                                ),
                            filterTransaction: (transaction, state) => {
                                if (!transaction.docChanged) return true;
                                if (
                                    countOversizedTableRowsAndColumns(transaction.doc) >
                                    countOversizedTableRowsAndColumns(state.doc)
                                ) {
                                    callbacks.current.onTableLimitReached?.();
                                    return false;
                                }
                                if (
                                    countUnsupportedNoteListBlocks(transaction.doc) >
                                    countUnsupportedNoteListBlocks(state.doc)
                                )
                                    return false;
                                const next = transaction.doc.toJSON() as JSONContent;
                                if (
                                    !callbacks.current.canChange ||
                                    callbacks.current.canChange(next) ||
                                    JSON.stringify(next).length < JSON.stringify(state.doc.toJSON()).length
                                )
                                    return true;
                                callbacks.current.onLimitReached?.();
                                return false;
                            },
                        }),
                    ];
                },
            }),
        ],
        [],
    );

    const editor = useEditor({
        extensions,
        content: noteContentForEditing(props.value),
        immediatelyRender: false,
        shouldRerenderOnTransaction: false,
        editorProps: {
            transformPasted: (slice, view) => fitPastedListBlocks(slice, view.state.selection.$from),
            // Returning nothing hands the paste back to ProseMirror's own plain-text parser.
            clipboardTextParser: (text, $context, plain) =>
                (plain ? null : pastedMarkdownSlice(text, $context.doc.type.schema)) as Slice,
            handleKeyDown: (view, event) => {
                if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return false;
                const line = view.state.selection.$head.parent;
                if (!line.isTextblock || line.type.name === 'codeBlock' || !line.content.size) return false;
                const alignment = (line.attrs.textAlign ?? callbacks.current.documentAlignment) as NoteAlignment;
                enterAlignment.current = alignment;
                if (alignment !== callbacks.current.alignment) callbacks.current.onAlignmentChange(alignment);
                return false;
            },
            handleDOMEvents: {
                dragover: (_view, event) => hideFileDropCursor(event),
            },
            handleDrop: (_view, event) => refuseFileDrop(event),
            handleClick: (_view, _pos, event) => {
                const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
                if (!anchor || !(event.metaKey || event.ctrlKey)) return false;
                window.open((anchor as HTMLAnchorElement).href, '_blank', 'noopener,noreferrer');
                return true;
            },
            attributes: { role: 'textbox', 'aria-label': 'Note', 'aria-multiline': 'true', spellcheck: 'true' },
        },
        onUpdate: ({ editor: current }) => {
            const document = current.getJSON();
            lastEmitted.current = JSON.stringify(document);
            callbacks.current.onChange(document);
        },
        onFocus: () => setEditing(true),
    });

    const toolbar = useEditorState({
        editor,
        selector: ({ editor: current }) => {
            if (!current) return null;
            const { selection } = current.state;
            const line = selection.$head.parent;
            const emptyLine = !(selection instanceof CellSelection) && (!line.isTextblock || line.content.size === 0);
            const lineAlignment = (
                selection instanceof CellSelection ? current.getAttributes('paragraph').textAlign : line.attrs.textAlign
            ) as NoteAlignment | null;
            const alignment = !editing || emptyLine ? props.alignment : (lineAlignment ?? props.documentAlignment);
            return {
                traits: readNoteTraits(readNoteSelection(current, alignment)),
                table: readNoteTableSelection(current),
                hasStoredMarks: Boolean(current.state.storedMarks?.length),
            };
        },
    });
    const live = editing && props.isOpen ? toolbar : null;
    const canEdit = Boolean(editor) && editing;
    const linkActive = Boolean(live?.traits.link?.active);
    const tableSelection = live?.table ?? null;

    useLayoutEffect(() => {
        if (!editor) return;
        const serialized = JSON.stringify(props.value);
        if (serialized === lastEmitted.current) return;
        const incoming = createDocument(noteContentForEditing(props.value), editor.schema);
        lastEmitted.current = serialized;
        if (incoming.eq(editor.state.doc)) return;
        editor.view.updateState(EditorState.create({ doc: incoming, plugins: editor.state.plugins }));
        editor.view.dispatch(editor.state.tr.setMeta('preventUpdate', true).setMeta('addToHistory', false));
        setTableMenuAnchor(null);
        setLinkTarget(null);
        if (!editor.isFocused) setEditing(false);
    }, [editor, props.value]);

    const finishEditing = useCallback(() => {
        const selection = document.getSelection();
        if (editor && !editor.isDestroyed)
            editor.view.dispatch(
                editor.state.tr.setSelection(Selection.atEnd(editor.state.doc)).setMeta('addToHistory', false),
            );
        if (selection?.anchorNode && editor?.view.dom.contains(selection.anchorNode)) selection.removeAllRanges();
        if (editor?.view.hasFocus()) editor.view.dom.blur();
        setEditing(false);
        callbacks.current.onBlur();
    }, [editor]);

    useEffect(() => {
        if (!editing || tableMenuAnchor || linkTarget) return;
        const leaveNote = (event: PointerEvent) => {
            const target = event.target;
            if (!(target instanceof Node) || !editorBoundary.current?.contains(target)) finishEditing();
        };
        document.addEventListener('pointerdown', leaveNote, true);
        return () => document.removeEventListener('pointerdown', leaveNote, true);
    }, [editing, tableMenuAnchor, linkTarget, finishEditing]);

    useEffect(() => {
        if (!props.isOpen && editing) finishEditing();
    }, [props.isOpen, editing, finishEditing]);

    useEffect(() => {
        if (!editor || !props.isOpen || !props.focusRequested) return;
        editor.commands.focus('end');
        callbacks.current.onFocusHandled?.();
    }, [editor, props.isOpen, props.focusRequested]);

    const insertTable = () => {
        if (!editor || !live?.traits.table?.available || tableSelection) return;
        const { from, to } = editor.state.selection;
        const selected = editor.state.doc.textBetween(from, to, '\n', (node) =>
            node.type.name === 'hardBreak' ? '\n' : '',
        );
        const table = tableFromNoteSelection(selected);
        if (!table) {
            props.onTableLimitReached?.();
            return;
        }
        editor
            .chain()
            .focus()
            .insertContent(table)
            .command(({ tr }) => {
                let tablePosition = -1;
                tr.doc.nodesBetween(tr.mapping.map(from, -1), tr.doc.content.size, (node, position) => {
                    if (tablePosition >= 0) return false;
                    if (node.type.name !== 'table') return;
                    tablePosition = position;
                    return false;
                });
                if (tablePosition >= 0) tr.setSelection(TextSelection.near(tr.doc.resolve(tablePosition + 1)));
                return true;
            })
            .run();
    };

    const changeTable = ({ id: action, keepOpen }: OptionMenuItem) => {
        if (!editor) return;
        const selection = readNoteTableSelection(editor);
        if (selection) {
            const chain = editor.chain();
            if (action === 'append-row' && selection.canAppendRow) chain.addRowAfter().run();
            if (action === 'append-column' && selection.canAppendColumn) chain.addColumnAfter().run();
            if (action === 'remove-row' && selection.canRemoveRow) chain.deleteRow().run();
            if (action === 'remove-column' && selection.canRemoveColumn) chain.deleteColumn().run();
            if (action === 'remove-table') chain.deleteTable().run();
        }
        if (!keepOpen || !readNoteTableSelection(editor)) {
            setTableMenuAnchor(null);
            editor.commands.focus();
        }
    };

    const href = normalizeNoteLink(linkValue);
    const valid = href !== null && (Boolean(href) || linkActive);
    const linkDialog = useFrozenWhileOpen({ linkActive, linkValue, href, valid }, linkTarget !== null);
    const closeLink = () => {
        setLinkTarget(null);
        editor?.commands.focus();
    };
    const saveLink = () => {
        if (!editor || !valid || href === null || editor.state.doc !== linkTarget) return;
        const chain = editor.chain().focus().extendMarkRange('link');
        if (!href) chain.unsetLink().run();
        else if (editor.state.selection.empty && !linkActive)
            chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
        else chain.unsetCode().setLink({ href }).run();
        closeLink();
    };

    const changeAlignment = (value: NoteAlignment) => {
        props.onAlignmentChange(value);
        editor
            ?.chain()
            .focus()
            .command(({ tr }) => {
                alignCurrentNoteBlock(tr, value);
                return true;
            })
            .run();
    };

    const actions: NoteTraitActions = {
        openLink: () => {
            if (!editor) return;
            setLinkValue(editor.getAttributes('link').href ?? '');
            setLinkTarget(editor.state.doc);
        },
        openTableMenu: setTableMenuAnchor,
        insertTable,
        changeAlignment,
    };

    const traitButton = (trait: NoteTrait) => {
        const state = live?.traits[trait.id] ?? { active: false, available: false };
        const label = trait.label(state);
        return (
            <TooltipButton
                key={trait.id}
                label={label}
                aria-label={label}
                size="small"
                disabled={!canEdit || !state.available}
                color={state.active ? 'primary' : 'default'}
                aria-pressed={state.active}
                onClick={(event) => {
                    if (editor) trait.apply(readNoteSelection(editor, props.alignment), actions, event.currentTarget);
                }}
                sx={trait.text ? toolbarTextSx : toolbarButtonSx}
            >
                {trait.icon(state)}
            </TooltipButton>
        );
    };

    return (
        <Box
            ref={editorBoundary}
            onBlur={(event) => {
                if (!editing || tableMenuAnchor || linkTarget || event.currentTarget.contains(event.relatedTarget))
                    return;
                finishEditing();
            }}
            sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
        >
            <Box
                onMouseDown={(event) => event.preventDefault()}
                sx={{ borderBottom: 1, borderColor: 'divider' }}
                role="toolbar"
                aria-label="Note formatting"
            >
                {NOTE_TOOLBAR.map((row, index) => (
                    <Box key={index}>
                        {index > 0 && <Divider />}
                        <Box sx={toolbarRowSx}>{row.map(traitButton)}</Box>
                    </Box>
                ))}
            </Box>
            <Box
                onClick={() => editor?.commands.focus()}
                data-note-empty={(empty && !toolbar?.hasStoredMarks) || undefined}
                sx={{
                    ...noteEditorSx,
                    textAlign: props.documentAlignment,
                    direction: 'var(--note-text-direction)',
                    '--note-text-direction': props.documentAlignment === 'right' ? 'rtl' : 'ltr',
                    '--note-new-block-direction': props.alignment === 'right' ? 'rtl' : 'ltr',
                    '--note-new-block-alignment': props.alignment,
                    '& > div': { display: 'flex', flexDirection: 'column', flex: 1 },
                }}
            >
                <EditorContent editor={editor} />
            </Box>
            <OptionMenu
                anchor={tableMenuAnchor}
                setAnchor={setTableMenuAnchor}
                onClose={(reason) => {
                    if (reason === 'escapeKeyDown') editor?.commands.focus();
                    else finishEditing();
                }}
                items={[
                    {
                        id: 'append',
                        label: 'Append',
                        icon: AddIcon,
                        items: [
                            { id: 'append-row', label: 'Row', disabled: !tableSelection?.canAppendRow, keepOpen: true },
                            {
                                id: 'append-column',
                                label: 'Column',
                                disabled: !tableSelection?.canAppendColumn,
                                keepOpen: true,
                            },
                        ],
                    },
                    {
                        id: 'remove',
                        label: 'Remove',
                        icon: RemoveIcon,
                        items: [
                            { id: 'remove-row', label: 'Row', disabled: !tableSelection?.canRemoveRow, keepOpen: true },
                            {
                                id: 'remove-column',
                                label: 'Column',
                                disabled: !tableSelection?.canRemoveColumn,
                                keepOpen: true,
                            },
                        ],
                    },
                    { id: 'remove-table', label: 'Remove table', icon: DeleteIcon, color: 'error' },
                ]}
                onClick={changeTable}
            />
            <ContentDialog
                isOpen={linkTarget !== null}
                title="Link"
                onCancel={closeLink}
                onConfirm={saveLink}
                sx={(theme) => ({
                    [theme.breakpoints.down(DESKTOP_BREAKPOINT)]: { zIndex: theme.zIndex.snackbar + 3 },
                })}
            >
                <FieldValidity valid={linkDialog.valid} />
                <TextField
                    autoFocus
                    fullWidth
                    label="URL"
                    slotProps={
                        linkDialog.linkActive && linkDialog.href
                            ? {
                                  input: {
                                      endAdornment: (
                                          <InputAdornment position="end">
                                              <IconButton
                                                  component="a"
                                                  size="small"
                                                  href={linkDialog.href}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  aria-label="Open link in a new tab"
                                              >
                                                  <OpenInNewIcon fontSize="small" />
                                              </IconButton>
                                          </InputAdornment>
                                      ),
                                  },
                              }
                            : undefined
                    }
                    placeholder="https://example.com"
                    value={linkDialog.linkValue}
                    error={linkDialog.href === null}
                    helperText={linkDialog.href === null ? 'Enter a valid link.' : undefined}
                    onChange={(event) => setLinkValue(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            saveLink();
                        }
                    }}
                />
            </ContentDialog>
        </Box>
    );
}
