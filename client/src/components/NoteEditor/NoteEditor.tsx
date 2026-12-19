import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ElementType, MouseEventHandler, ReactNode } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { createDocument, Extension } from '@tiptap/core';
import type { JSONContent } from '@tiptap/core';
import { EditorState, Plugin, TextSelection } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import OpenInNewIcon from '@mui/icons-material/OpenInNewTwoTone';
import { Box, Divider, IconButton, InputAdornment, TextField } from '@mui/material';
import FormatQuoteIcon from '@mui/icons-material/FormatQuoteTwoTone';
import HorizontalRuleIcon from '@mui/icons-material/HorizontalRuleTwoTone';
import TableChartIcon from '@mui/icons-material/TableChartTwoTone';
import SettingsIcon from '@mui/icons-material/SettingsTwoTone';
import AddIcon from '@mui/icons-material/AddTwoTone';
import RemoveIcon from '@mui/icons-material/RemoveTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteOutlineTwoTone';
import ChecklistIcon from '@mui/icons-material/ChecklistTwoTone';
import { ContentDialog, FieldValidity } from 'components/Dialog/ContentDialog';
import { DESKTOP_BREAKPOINT } from 'hooks/useResponsive';
import { TooltipButton } from 'components/TooltipButton/TooltipButton';
import { OptionMenu } from 'components/OptionMenu';
import type { OptionMenuItem } from 'components/OptionMenu';
import {
    ALIGN_BUTTONS,
    CODE_BLOCK_BUTTON,
    EXTRA_FORMAT_BUTTONS,
    FORMAT_BUTTONS,
    INDENT_BUTTON,
    INLINE_CODE_BUTTON,
    LINK_BUTTON,
    LIST_BUTTONS,
    OUTDENT_BUTTON,
    iconBtnSx,
} from 'layouts/NoteDrawerLayout/NoteDrawerLayout.model';
import {
    alignCurrentNoteBlock,
    alignNewNoteBlocks,
    countOversizedTableRowsAndColumns,
    countUnsupportedNoteListBlocks,
    continueOrderedNoteLists,
    noteContentForEditing,
    normalizeNoteLink,
    noteEditorSx,
    readNoteTableSelection,
    tableFromNoteSelection,
} from './NoteEditor.model';
import type { NoteAlignment } from './NoteEditor.model';
import { noteExtensions, shiftNoteIndent, toggleNoteList } from './noteExtensions';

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

export default function NoteEditor(props: NoteEditorProps) {
    const callbacks = useRef(props);
    useEffect(() => {
        callbacks.current = props;
    }, [props]);
    const lastEmitted = useRef('');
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

    const extensions = useMemo(
        () => [
            ...noteExtensions(),
            // eslint-disable-next-line react-hooks/refs
            Extension.create({
                name: 'noteLimit',
                addProseMirrorPlugins() {
                    return [
                        new Plugin({
                            appendTransaction: (transactions, previous, state) =>
                                continueOrderedNoteLists(transactions, previous, state) ??
                                alignNewNoteBlocks(transactions, state, callbacks.current.alignment, previous),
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

    const selection = useEditorState({
        editor,
        selector: ({ editor: current }) =>
            current
                ? {
                      link: current.isActive('link'),
                      bold: current.isActive('bold'),
                      italic: current.isActive('italic'),
                      underlined:
                          current.isActive('underline') ||
                          (current.isActive('link') && current.getAttributes('link').underlined !== false),
                      hasStoredMarks: Boolean(current.state.storedMarks?.length),
                      strikethrough: current.isActive('strike'),
                      code: current.isActive('code'),
                      codeblock: current.isActive('codeBlock'),
                      list: current.isActive('listItem') || current.isActive('taskItem'),
                      highlight: current.isActive('highlight'),
                      superscript: current.isActive('superscript'),
                      subscript: current.isActive('subscript'),
                      blockquote: current.isActive('blockquote'),
                      ul: current.isActive('bulletList'),
                      ol: current.isActive('orderedList'),
                      checklist: current.isActive('taskList'),
                      heading: current.isActive('heading') ? (current.getAttributes('heading').level as number) : 0,
                      alignment: (current.state.selection instanceof CellSelection
                          ? current.getAttributes('paragraph').textAlign
                          : current.state.selection.$head.parent.attrs.textAlign) as NoteAlignment | null,
                      table: readNoteTableSelection(current),
                      emptyLine:
                          !(current.state.selection instanceof CellSelection) &&
                          (!current.state.selection.$head.parent.isTextblock ||
                              current.state.selection.$head.parent.content.size === 0),
                  }
                : null,
    });
    const active = editing && props.isOpen ? selection : null;
    const canEdit = Boolean(editor) && editing;
    const inTableOrList = Boolean(active?.table || active?.list);
    const currentAlignment =
        !active || active.emptyLine ? props.alignment : (active.alignment ?? props.documentAlignment);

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

    const format = (key: string) => {
        if (!editor || (key === 'codeblock' && inTableOrList)) return;
        if (key === 'link') {
            setLinkValue(editor.getAttributes('link').href ?? '');
            setLinkTarget(editor.state.doc);
            return;
        }
        const chain = editor.chain().focus();
        if (key === 'code') {
            chain.toggleCode().run();
            return;
        }
        if (key === 'codeblock') {
            chain.toggleCodeBlock().run();
            return;
        }
        if (key === 'underlined' && active?.link) {
            chain.extendMarkRange('link').updateAttributes('link', { underlined: !active.underlined });
            if (active.underlined) chain.unsetUnderline();
            chain.run();
            return;
        }
        chain.unsetCode();
        switch (key) {
            case 'bold':
                chain.toggleBold().run();
                break;
            case 'italic':
                chain.toggleItalic().run();
                break;
            case 'underlined':
                chain.toggleUnderline().run();
                break;
            case 'strikethrough':
                chain.toggleStrike().run();
                break;
            case 'highlight':
                chain.toggleHighlight().run();
                break;
            case 'superscript':
                chain.toggleSuperscript().run();
                break;
            case 'subscript':
                chain.toggleSubscript().run();
                break;
        }
    };

    const toolbarButton = (
        label: string,
        children: ReactNode,
        onClick: MouseEventHandler<HTMLButtonElement>,
        options: {
            key?: string | number;
            blocked?: boolean;
            pressed?: boolean;
            active?: boolean;
            heading?: boolean;
        } = {},
    ) => (
        <TooltipButton
            key={options.key}
            label={label}
            aria-label={label}
            size="small"
            disabled={!canEdit || options.blocked}
            color={(options.pressed ?? options.active) ? 'primary' : 'default'}
            aria-pressed={options.pressed}
            onClick={onClick}
            sx={
                options.heading
                    ? { ...iconBtnSx, fontSize: '0.65rem', fontWeight: 800, fontFamily: 'inherit' }
                    : iconBtnSx
            }
        >
            {children}
        </TooltipButton>
    );

    const formatButton = ({ key, label, icon: Icon }: { key: string; label: string; icon: ElementType }) =>
        toolbarButton(label, <Icon fontSize="small" />, () => format(key), {
            key,
            blocked: key === 'codeblock' && inTableOrList,
            pressed: Boolean(active?.[key as keyof typeof active]),
        });

    const indent = (increase: boolean) => editor?.chain().focus().command(shiftNoteIndent(increase)).run();

    const insertTable = () => {
        if (!editor || active?.table || active?.list) return;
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
    const valid = href !== null && (Boolean(href) || Boolean(active?.link));
    const closeLink = () => {
        setLinkTarget(null);
        editor?.commands.focus();
    };
    const saveLink = () => {
        if (!editor || !valid || href === null || editor.state.doc !== linkTarget) return;
        const chain = editor.chain().focus().extendMarkRange('link');
        if (!href) chain.unsetLink().run();
        else if (editor.state.selection.empty && !active?.link)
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
                <Box sx={toolbarRowSx}>
                    {FORMAT_BUTTONS.map(formatButton)}
                    {formatButton(LINK_BUTTON)}
                    {formatButton(INLINE_CODE_BUTTON)}
                </Box>
                <Divider />
                <Box sx={toolbarRowSx}>
                    {([1, 2, 3, 4, 5, 6] as const).map((level) =>
                        toolbarButton(
                            `Heading ${level}`,
                            `H${level}`,
                            () => editor?.chain().focus().toggleHeading({ level }).run(),
                            { key: level, blocked: inTableOrList, pressed: active?.heading === level, heading: true },
                        ),
                    )}
                    {toolbarButton(
                        'Blockquote',
                        <FormatQuoteIcon fontSize="small" />,
                        () => editor?.chain().focus().toggleBlockquote().run(),
                        { blocked: inTableOrList, pressed: Boolean(active?.blockquote) },
                    )}
                </Box>
                <Divider />
                <Box sx={toolbarRowSx}>
                    {toolbarButton(
                        'Divider',
                        <HorizontalRuleIcon fontSize="small" />,
                        () => editor?.chain().focus().setHorizontalRule().run(),
                        { blocked: inTableOrList },
                    )}
                    {EXTRA_FORMAT_BUTTONS.map(formatButton)}
                    {formatButton(CODE_BLOCK_BUTTON)}
                    {toolbarButton(
                        active?.table ? 'Table settings' : 'Table',
                        active?.table ? <SettingsIcon fontSize="small" /> : <TableChartIcon fontSize="small" />,
                        (event) => (active?.table ? setTableMenuAnchor(event.currentTarget) : insertTable()),
                        { blocked: Boolean(active?.list && !active?.table), active: Boolean(active?.table) },
                    )}
                    {toolbarButton(INDENT_BUTTON.label, <INDENT_BUTTON.icon fontSize="small" />, () => indent(true))}
                    {toolbarButton(OUTDENT_BUTTON.label, <OUTDENT_BUTTON.icon fontSize="small" />, () => indent(false))}
                </Box>
                <Divider />
                <Box sx={toolbarRowSx}>
                    {LIST_BUTTONS.map(({ key, label, icon: Icon }) =>
                        toolbarButton(
                            label,
                            <Icon fontSize="small" />,
                            () =>
                                editor
                                    ?.chain()
                                    .focus()
                                    .command(toggleNoteList(key === 'ul' ? 'bulletList' : 'orderedList'))
                                    .run(),
                            { key, pressed: Boolean(active?.[key as 'ul' | 'ol']) },
                        ),
                    )}
                    {toolbarButton(
                        'Checklist',
                        <ChecklistIcon fontSize="small" />,
                        () => editor?.chain().focus().command(toggleNoteList('taskList')).run(),
                        { pressed: Boolean(active?.checklist) },
                    )}
                    {ALIGN_BUTTONS.map(({ value, label, icon: Icon }) =>
                        toolbarButton(label, <Icon fontSize="small" />, () => changeAlignment(value), {
                            key: value,
                            pressed: editing && currentAlignment === value,
                        }),
                    )}
                </Box>
            </Box>
            <Box
                onClick={() => editor?.commands.focus()}
                data-note-empty={(empty && !selection?.hasStoredMarks) || undefined}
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
                            { id: 'append-row', label: 'Row', disabled: !active?.table?.canAppendRow, keepOpen: true },
                            {
                                id: 'append-column',
                                label: 'Column',
                                disabled: !active?.table?.canAppendColumn,
                                keepOpen: true,
                            },
                        ],
                    },
                    {
                        id: 'remove',
                        label: 'Remove',
                        icon: RemoveIcon,
                        items: [
                            { id: 'remove-row', label: 'Row', disabled: !active?.table?.canRemoveRow, keepOpen: true },
                            {
                                id: 'remove-column',
                                label: 'Column',
                                disabled: !active?.table?.canRemoveColumn,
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
                confirmLabel={active?.link && !linkValue.trim() ? 'Remove link' : undefined}
                sx={(theme) => ({
                    [theme.breakpoints.down(DESKTOP_BREAKPOINT)]: { zIndex: theme.zIndex.snackbar + 3 },
                })}
            >
                <FieldValidity valid={valid} />
                <TextField
                    autoFocus
                    fullWidth
                    label="URL"
                    slotProps={
                        active?.link && href
                            ? {
                                  input: {
                                      endAdornment: (
                                          <InputAdornment position="end">
                                              <IconButton
                                                  component="a"
                                                  size="small"
                                                  href={href}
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
                    value={linkValue}
                    error={href === null}
                    helperText={href === null ? 'Enter a valid link.' : undefined}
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
