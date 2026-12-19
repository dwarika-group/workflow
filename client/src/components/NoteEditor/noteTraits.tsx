import type { ElementType, ReactNode } from 'react';
import type { ChainedCommands, Editor } from '@tiptap/core';
import type { Level } from '@tiptap/extension-heading';
import { CellSelection, isInTable } from '@tiptap/pm/tables';
import LinkIcon from '@mui/icons-material/LinkTwoTone';
import FormatBoldIcon from '@mui/icons-material/FormatBoldTwoTone';
import FormatItalicIcon from '@mui/icons-material/FormatItalicTwoTone';
import FormatUnderlinedIcon from '@mui/icons-material/FormatUnderlinedTwoTone';
import StrikethroughSIcon from '@mui/icons-material/StrikethroughSTwoTone';
import CodeIcon from '@mui/icons-material/CodeTwoTone';
import TerminalIcon from '@mui/icons-material/TerminalTwoTone';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulletedTwoTone';
import FormatListNumberedIcon from '@mui/icons-material/FormatListNumberedTwoTone';
import ChecklistIcon from '@mui/icons-material/ChecklistTwoTone';
import FormatAlignLeftIcon from '@mui/icons-material/FormatAlignLeftTwoTone';
import FormatAlignCenterIcon from '@mui/icons-material/FormatAlignCenterTwoTone';
import FormatAlignRightIcon from '@mui/icons-material/FormatAlignRightTwoTone';
import FormatAlignJustifyIcon from '@mui/icons-material/FormatAlignJustifyTwoTone';
import FormatIndentIncreaseIcon from '@mui/icons-material/FormatIndentIncreaseTwoTone';
import FormatIndentDecreaseIcon from '@mui/icons-material/FormatIndentDecreaseTwoTone';
import SuperscriptIcon from '@mui/icons-material/SuperscriptTwoTone';
import SubscriptIcon from '@mui/icons-material/SubscriptTwoTone';
import HighlightIcon from '@mui/icons-material/BorderColorTwoTone';
import FormatQuoteIcon from '@mui/icons-material/FormatQuoteTwoTone';
import HorizontalRuleIcon from '@mui/icons-material/HorizontalRuleTwoTone';
import TableChartIcon from '@mui/icons-material/TableChartTwoTone';
import SettingsIcon from '@mui/icons-material/SettingsTwoTone';
import type { NoteAlignment } from './noteFormat';
import { shiftNoteIndent, toggleNoteList } from './noteExtensions';

export interface NoteSelection {
    editor: Editor;
    inList: boolean;
    inTable: boolean;
    inCodeBlock: boolean;
    alignment: NoteAlignment;
}

export interface NoteTraitState {
    active: boolean;
    available: boolean;
}

export interface NoteTraitActions {
    openLink: () => void;
    openTableMenu: (anchor: HTMLElement) => void;
    insertTable: () => void;
    changeAlignment: (alignment: NoteAlignment) => void;
}

export interface NoteTrait {
    id: string;
    label: (state: NoteTraitState) => string;
    icon: (state: NoteTraitState) => ReactNode;
    text?: boolean;
    read: (selection: NoteSelection) => NoteTraitState;
    apply: (selection: NoteSelection, actions: NoteTraitActions, anchor: HTMLElement) => void;
}

type Command = (chain: ChainedCommands) => ChainedCommands;

const fixed = (label: string) => () => label;
const iconOf = (Icon: ElementType) => () => <Icon fontSize="small" />;
const can = (editor: Editor, command: Command) => command(editor.can().chain()).run();
const run = (editor: Editor, command: Command) => command(editor.chain().focus()).run();
const blockAllowed = ({ inList, inTable }: NoteSelection) => !inList && !inTable;

export function readNoteSelection(editor: Editor, alignment: NoteAlignment): NoteSelection {
    return {
        editor,
        inList: editor.isActive('listItem') || editor.isActive('taskItem'),
        inTable: isInTable(editor.state) || editor.state.selection instanceof CellSelection,
        inCodeBlock: editor.isActive('codeBlock'),
        alignment,
    };
}

const markTrait = (id: string, label: string, Icon: ElementType, mark: string, toggle: Command): NoteTrait => {
    const command: Command = (chain) => toggle(chain.unsetCode());
    return {
        id,
        label: fixed(label),
        icon: iconOf(Icon),
        read: (selection) => ({
            active: selection.editor.isActive(mark),
            available: !selection.inCodeBlock && can(selection.editor, command),
        }),
        apply: ({ editor }) => run(editor, command),
    };
};

const linkUnderlined = (editor: Editor) => editor.isActive('link') && editor.getAttributes('link').underlined !== false;

const underlineTrait: NoteTrait = {
    ...markTrait('underline', 'Underline', FormatUnderlinedIcon, 'underline', (chain) => chain.toggleUnderline()),
    read: ({ editor, inCodeBlock }) => ({
        active: editor.isActive('underline') || linkUnderlined(editor),
        available: !inCodeBlock,
    }),
    apply: ({ editor }) => {
        if (!editor.isActive('link')) {
            run(editor, (chain) => chain.unsetCode().toggleUnderline());
            return;
        }
        const underlined = editor.isActive('underline') || linkUnderlined(editor);
        run(editor, (chain) => {
            const next = chain.extendMarkRange('link').updateAttributes('link', { underlined: !underlined });
            return underlined ? next.unsetUnderline() : next;
        });
    },
};

const codeTrait: NoteTrait = {
    id: 'code',
    label: fixed('Code inline'),
    icon: iconOf(CodeIcon),
    read: ({ editor, inCodeBlock }) => ({
        active: editor.isActive('code'),
        available: !inCodeBlock && can(editor, (chain) => chain.toggleCode()),
    }),
    apply: ({ editor }) => run(editor, (chain) => chain.toggleCode()),
};

const linkTrait: NoteTrait = {
    id: 'link',
    label: fixed('Link'),
    icon: iconOf(LinkIcon),
    read: ({ editor, inCodeBlock }) => ({ active: editor.isActive('link'), available: !inCodeBlock }),
    apply: (_selection, actions) => actions.openLink(),
};

const blockTrait = (
    id: string,
    label: string,
    icon: () => ReactNode,
    isActive: (editor: Editor) => boolean,
    command: Command,
    text = false,
): NoteTrait => ({
    id,
    label: fixed(label),
    icon,
    text,
    read: (selection) => ({
        active: isActive(selection.editor),
        available: blockAllowed(selection) && can(selection.editor, command),
    }),
    apply: ({ editor }) => run(editor, command),
});

const headingTrait = (level: Level) =>
    blockTrait(
        `heading-${level}`,
        `Heading ${level}`,
        () => `H${level}`,
        (editor) => editor.isActive('heading', { level }),
        (chain) => chain.toggleHeading({ level }),
        true,
    );

const dividerTrait: NoteTrait = {
    ...blockTrait(
        'divider',
        'Divider',
        iconOf(HorizontalRuleIcon),
        () => false,
        (chain) => chain.setHorizontalRule(),
    ),
    read: (selection) => ({
        active: false,
        available:
            blockAllowed(selection) &&
            !selection.inCodeBlock &&
            can(selection.editor, (chain) => chain.setHorizontalRule()),
    }),
};

const tableTrait: NoteTrait = {
    id: 'table',
    label: ({ active }) => (active ? 'Table settings' : 'Table'),
    icon: ({ active }) => (active ? <SettingsIcon fontSize="small" /> : <TableChartIcon fontSize="small" />),
    read: ({ inTable, inList, inCodeBlock }) => ({ active: inTable, available: inTable || (!inList && !inCodeBlock) }),
    apply: ({ inTable }, actions, anchor) => (inTable ? actions.openTableMenu(anchor) : actions.insertTable()),
};

const indentTrait = (increase: boolean): NoteTrait => {
    const command: Command = (chain) => chain.command(shiftNoteIndent(increase));
    return {
        id: increase ? 'indent' : 'outdent',
        label: fixed(increase ? 'Indent' : 'Outdent'),
        icon: iconOf(increase ? FormatIndentIncreaseIcon : FormatIndentDecreaseIcon),
        read: ({ editor }) => ({ active: false, available: can(editor, command) }),
        apply: ({ editor }) => run(editor, command),
    };
};

const listTrait = (id: string, label: string, Icon: ElementType, type: 'bulletList' | 'orderedList' | 'taskList') => {
    const command: Command = (chain) => chain.command(toggleNoteList(type));
    return {
        id,
        label: fixed(label),
        icon: iconOf(Icon),
        read: ({ editor }: NoteSelection) => ({ active: editor.isActive(type), available: can(editor, command) }),
        apply: ({ editor }: NoteSelection) => run(editor, command),
    } satisfies NoteTrait;
};

const alignTrait = (value: NoteAlignment, label: string, Icon: ElementType): NoteTrait => ({
    id: `align-${value}`,
    label: fixed(label),
    icon: iconOf(Icon),
    read: ({ alignment }) => ({ active: alignment === value, available: true }),
    apply: (_selection, actions) => actions.changeAlignment(value),
});

export const NOTE_TOOLBAR: readonly (readonly NoteTrait[])[] = [
    [
        markTrait('bold', 'Bold', FormatBoldIcon, 'bold', (chain) => chain.toggleBold()),
        markTrait('italic', 'Italic', FormatItalicIcon, 'italic', (chain) => chain.toggleItalic()),
        underlineTrait,
        markTrait('strike', 'Strikethrough', StrikethroughSIcon, 'strike', (chain) => chain.toggleStrike()),
        markTrait('highlight', 'Highlight', HighlightIcon, 'highlight', (chain) => chain.toggleHighlight()),
        linkTrait,
        codeTrait,
    ],
    [
        ...([1, 2, 3, 4, 5, 6] as const).map(headingTrait),
        blockTrait(
            'blockquote',
            'Blockquote',
            iconOf(FormatQuoteIcon),
            (editor) => editor.isActive('blockquote'),
            (chain) => chain.toggleBlockquote(),
        ),
    ],
    [
        dividerTrait,
        markTrait('superscript', 'Superscript', SuperscriptIcon, 'superscript', (chain) => chain.toggleSuperscript()),
        markTrait('subscript', 'Subscript', SubscriptIcon, 'subscript', (chain) => chain.toggleSubscript()),
        blockTrait(
            'codeblock',
            'Code block',
            iconOf(TerminalIcon),
            (editor) => editor.isActive('codeBlock'),
            (chain) => chain.toggleCodeBlock(),
        ),
        tableTrait,
        indentTrait(true),
        indentTrait(false),
    ],
    [
        listTrait('bullet-list', 'Bullet List', FormatListBulletedIcon, 'bulletList'),
        listTrait('ordered-list', 'Numbered List', FormatListNumberedIcon, 'orderedList'),
        listTrait('checklist', 'Checklist', ChecklistIcon, 'taskList'),
        alignTrait('left', 'Align left', FormatAlignLeftIcon),
        alignTrait('center', 'Align center', FormatAlignCenterIcon),
        alignTrait('right', 'Align right', FormatAlignRightIcon),
        alignTrait('justify', 'Justify', FormatAlignJustifyIcon),
    ],
];

export const NOTE_TRAITS = NOTE_TOOLBAR.flat();

export function readNoteTraits(selection: NoteSelection): Record<string, NoteTraitState> {
    return Object.fromEntries(NOTE_TRAITS.map((trait) => [trait.id, trait.read(selection)]));
}
