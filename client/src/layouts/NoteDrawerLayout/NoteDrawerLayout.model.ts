import LinkIcon from '@mui/icons-material/LinkTwoTone';
import FormatBoldIcon from '@mui/icons-material/FormatBoldTwoTone';
import FormatItalicIcon from '@mui/icons-material/FormatItalicTwoTone';
import FormatUnderlinedIcon from '@mui/icons-material/FormatUnderlinedTwoTone';
import StrikethroughSIcon from '@mui/icons-material/StrikethroughSTwoTone';
import CodeBlockIcon from '@mui/icons-material/CodeTwoTone';
import TerminalIcon from '@mui/icons-material/TerminalTwoTone';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulletedTwoTone';
import FormatListNumberedIcon from '@mui/icons-material/FormatListNumberedTwoTone';
import FormatAlignLeftIcon from '@mui/icons-material/FormatAlignLeftTwoTone';
import FormatAlignCenterIcon from '@mui/icons-material/FormatAlignCenterTwoTone';
import FormatAlignRightIcon from '@mui/icons-material/FormatAlignRightTwoTone';
import FormatAlignJustifyIcon from '@mui/icons-material/FormatAlignJustifyTwoTone';
import FormatIndentIncreaseIcon from '@mui/icons-material/FormatIndentIncreaseTwoTone';
import FormatIndentDecreaseIcon from '@mui/icons-material/FormatIndentDecreaseTwoTone';
import SuperscriptIcon from '@mui/icons-material/SuperscriptTwoTone';
import SubscriptIcon from '@mui/icons-material/SubscriptTwoTone';
import HighlightIcon from '@mui/icons-material/BorderColorTwoTone';
import {
    NAVIGATION_SAFE_AREA_INSET,
    APPBAR_HEIGHT,
    APPBAR_HEIGHT_MOBILE,
} from 'providers/LayoutProvider/LayoutProvider.model';

export const DRAWER_WIDTH = 300;

export const paperSx = {
    width: DRAWER_WIDTH,
    boxSizing: 'border-box' as const,
    top: {
        xs: `calc(${APPBAR_HEIGHT_MOBILE}px + env(safe-area-inset-top, 0px))`,
        sm: `calc(${APPBAR_HEIGHT}px + env(safe-area-inset-top, 0px))`,
    },
    bottom: NAVIGATION_SAFE_AREA_INSET,
    height: 'auto',
    overflow: 'hidden',
};

export const FORMAT_BUTTONS = [
    { key: 'bold', label: 'Bold', icon: FormatBoldIcon },
    { key: 'italic', label: 'Italic', icon: FormatItalicIcon },
    { key: 'underlined', label: 'Underline', icon: FormatUnderlinedIcon },
    { key: 'strikethrough', label: 'Strikethrough', icon: StrikethroughSIcon },
    { key: 'highlight', label: 'Highlight', icon: HighlightIcon },
];

export const LINK_BUTTON = { key: 'link', label: 'Link', icon: LinkIcon };
export const INLINE_CODE_BUTTON = { key: 'code', label: 'Code inline', icon: CodeBlockIcon };
export const CODE_BLOCK_BUTTON = { key: 'codeblock', label: 'Code block', icon: TerminalIcon };

export const INDENT_BUTTON = { label: 'Indent', icon: FormatIndentIncreaseIcon };
export const OUTDENT_BUTTON = { label: 'Outdent', icon: FormatIndentDecreaseIcon };

export const EXTRA_FORMAT_BUTTONS = [
    { key: 'superscript', label: 'Superscript', icon: SuperscriptIcon },
    { key: 'subscript', label: 'Subscript', icon: SubscriptIcon },
];

export const LIST_BUTTONS = [
    {
        key: 'ul',
        label: 'Bullet List',
        icon: FormatListBulletedIcon,
        prefix: '- ',
    },
    {
        key: 'ol',
        label: 'Numbered List',
        icon: FormatListNumberedIcon,
        prefix: '1. ',
    },
];

export const ALIGN_BUTTONS = [
    { value: 'left', label: 'Align left', icon: FormatAlignLeftIcon },
    { value: 'center', label: 'Align center', icon: FormatAlignCenterIcon },
    { value: 'right', label: 'Align right', icon: FormatAlignRightIcon },
    { value: 'justify', label: 'Justify', icon: FormatAlignJustifyIcon },
] as const;

export const iconBtnSx = { borderRadius: '50%', m: 0.5, width: 30, height: 30 } as const;
