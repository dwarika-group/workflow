import { alpha, createTheme } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import { keyframes } from '@mui/system';
import '@mui/x-date-pickers/themeAugmentation';
import React from 'react';
import PersonOutlineTwoToneIcon from '@mui/icons-material/PersonOutlineTwoTone';

import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDownTwoTone';
import CancelIcon from '@mui/icons-material/CancelTwoTone';
import CheckBoxIcon from '@mui/icons-material/CheckBoxTwoTone';
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlankTwoTone';
import IndeterminateCheckBoxIcon from '@mui/icons-material/IndeterminateCheckBoxTwoTone';
import RadioButtonCheckedIcon from '@mui/icons-material/RadioButtonCheckedTwoTone';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUncheckedTwoTone';
import CloseIcon from '@mui/icons-material/CloseTwoTone';
import CheckCircleIcon from '@mui/icons-material/CheckCircleTwoTone';
import ErrorIcon from '@mui/icons-material/ErrorTwoTone';
import InfoIcon from '@mui/icons-material/InfoTwoTone';
import WarningIcon from '@mui/icons-material/WarningTwoTone';

const MuiAvatar = {
    defaultProps: {
        children: React.createElement(PersonOutlineTwoToneIcon),
        draggable: false,
        onDragStart: (event: React.DragEvent<HTMLElement>) => event.preventDefault(),
        onContextMenu: (event: React.MouseEvent<HTMLElement>) => event.preventDefault(),
        slotProps: { img: { draggable: false } },
    },
    styleOverrides: {
        root: {
            WebkitTouchCallout: 'none',
            userSelect: 'none',
            '& img': { WebkitUserDrag: 'none', WebkitTouchCallout: 'none', userSelect: 'none' },
        },
    },
} as const;

interface ColorSwatch {
    light: string;
    main: string;
    dark: string;
    contrastText: string;
}

interface ModePalette {
    primary: ColorSwatch;
    secondary: ColorSwatch;
    error: ColorSwatch;
    success: ColorSwatch;
    warning: ColorSwatch;
    offline: { main: string };
    background: { default: string; paper: string };
    searchBar: { background: string; backgroundHover: string };
}

const DEFAULT_LIGHT_CONFIG: ModePalette = {
    primary: { light: '#6ec4ab', main: '#3d9478', dark: '#2a7a65', contrastText: '#ffffff' },
    secondary: { light: '#0d7a96', main: '#085f78', dark: '#064a5e', contrastText: '#ffffff' },
    error: { light: '#ef9a9a', main: '#d32f2f', dark: '#b71c1c', contrastText: '#ffffff' },
    success: { light: '#4caf50', main: '#2b7831', dark: '#1b5e20', contrastText: '#ffffff' },
    warning: { light: '#f4ae53', main: '#a65308', dark: '#773806', contrastText: '#ffffff' },
    offline: { main: '#9e9e9e' },
    background: { default: '#c4d4d3', paper: '#e2eeec' },
    searchBar: { background: '#c4d4d3', backgroundHover: '#c4d4d3' },
};

const DEFAULT_DARK_CONFIG: ModePalette = {
    primary: { light: '#52b39a', main: '#52b39a', dark: '#3a9080', contrastText: '#ffffff' },
    secondary: { light: '#b1d6e5', main: '#67bed9', dark: '#3a9db8', contrastText: '#ffffff' },
    error: { light: '#f2a19e', main: '#ef7976', dark: '#c0392b', contrastText: '#201010' },
    success: { light: '#81c784', main: '#6ac470', dark: '#388e3c', contrastText: '#000000' },
    warning: { light: '#ffcd88', main: '#f2ad54', dark: '#ad691b', contrastText: '#261400' },
    offline: { main: '#9e9e9e' },
    background: { default: '#0e1b22', paper: '#132530' },
    searchBar: { background: '#132530', backgroundHover: '#132530' },
};

const lightConfig = DEFAULT_LIGHT_CONFIG;
const darkConfig = DEFAULT_DARK_CONFIG;
const MuiLink = { defaultProps: { color: 'text.secondary' } };

export const INPUT_HINT_COLOR = 'var(--app-input-hint)';
const inputPlaceholder = { color: INPUT_HINT_COLOR, WebkitTextFillColor: INPUT_HINT_COLOR, opacity: 1 } as const;
export const mutedInputPlaceholder = (theme: Theme) => ({
    color: theme.palette.action.disabled,
    WebkitTextFillColor: theme.palette.action.disabled,
    opacity: 1,
});
const MuiInputBase = {
    styleOverrides: {
        input: {
            '&::placeholder': inputPlaceholder,
        },
    },
};

export const fadeUp = keyframes`
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
`;

export const fadeDown = keyframes`
    from { opacity: 1; transform: translateY(0); }
    to { opacity: 0; transform: translateY(12px); }
`;

export const spaceBetween = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
} as const;

export const SPACING_UNIT_PX = 8;
export const TOUCH_DEVICE_MEDIA_QUERY = '@media (hover: none)';
export const BOTTOM_NAV_TOUCH_PADDING_PX = 16;
export const APP_SPACING = { xs: 1.5, sm: 1.5 } as const;

export const statusBadgeSlotProps = {
    badge: { 'aria-hidden': true, sx: { color: 'primary.contrastText' } },
} as const;

const MuiPickersOutlinedInput = {
    styleOverrides: {
        root: ({ theme }: { theme: Pick<Theme, 'palette'> }) => ({
            '&.Mui-disabled *': {
                color: theme.palette.text.disabled,
            },
            '&.Mui-disabled .MuiPickersSectionList-sectionContent[aria-valuetext="Empty"]': {
                color: INPUT_HINT_COLOR,
            },
        }),
    },
};

const BADGE_SIZE = 20;

const commonComponents = {
    MuiButtonBase: {
        styleOverrides: {
            root: {
                '& .MuiTouchRipple-child.MuiTouchRipple-childLeaving': { opacity: 0, animationFillMode: 'forwards' },
            },
        },
    },
    MuiBadge: {
        styleOverrides: {
            standard: {
                height: BADGE_SIZE,
                minWidth: BADGE_SIZE,
                padding: '0 6px',
                borderRadius: BADGE_SIZE / 2,
                fontSize: '0.75rem',
                fontWeight: 700,
                lineHeight: 1,
            },
        },
    },
    MuiAlert: {
        defaultProps: {
            slots: { closeIcon: CloseIcon },
            iconMapping: {
                success: React.createElement(CheckCircleIcon, { fontSize: 'inherit' }),
                info: React.createElement(InfoIcon, { fontSize: 'inherit' }),
                warning: React.createElement(WarningIcon, { fontSize: 'inherit' }),
                error: React.createElement(ErrorIcon, { fontSize: 'inherit' }),
            },
        },
    },
    MuiAutocomplete: {
        defaultProps: {
            clearIcon: React.createElement(CloseIcon, { fontSize: 'small' }),
            popupIcon: React.createElement(ArrowDropDownIcon),
        },
        styleOverrides: {
            popper: ({ theme }) => ({
                zIndex: theme.zIndex.snackbar + 2,
            }),
        },
    },
    MuiAvatar,
    MuiCheckbox: {
        defaultProps: {
            icon: React.createElement(CheckBoxOutlineBlankIcon),
            checkedIcon: React.createElement(CheckBoxIcon),
            indeterminateIcon: React.createElement(IndeterminateCheckBoxIcon),
        },
    },
    MuiChip: {
        defaultProps: { deleteIcon: React.createElement(CancelIcon) },
    },
    MuiDialog: {
        styleOverrides: {
            container: {
                position: 'relative',
                insetBlockStart: 'var(--dialog-viewport-top, 0px)',
                height: 'var(--dialog-viewport-height, 100dvh)',
                boxSizing: 'border-box',
                paddingBlockStart: 'max(0px, calc(env(safe-area-inset-top, 0px) - var(--dialog-viewport-top, 0px)))',
                paddingBlockEnd:
                    'max(0px, calc(env(safe-area-inset-bottom, 0px) - var(--dialog-viewport-bottom, 0px)))',
                paddingInlineStart: 'env(safe-area-inset-left, 0px)',
                paddingInlineEnd: 'env(safe-area-inset-right, 0px)',
            },
        },
    },
    MuiInputBase,
    MuiLink,
    MuiNativeSelect: {
        defaultProps: { IconComponent: ArrowDropDownIcon },
    },
    MuiPickersOutlinedInput,
    MuiRadio: {
        defaultProps: {
            icon: React.createElement(RadioButtonUncheckedIcon),
            checkedIcon: React.createElement(RadioButtonCheckedIcon),
        },
    },
    MuiSelect: {
        defaultProps: { IconComponent: ArrowDropDownIcon },
    },
} satisfies Theme['components'];

declare module '@mui/material/styles' {
    interface Palette {
        searchBar: { background: string; backgroundHover: string };
        offline: { main: string };
    }
    interface PaletteOptions {
        searchBar?: { background?: string; backgroundHover?: string };
        offline?: { main?: string };
    }
}

const typography = {
    caption: {
        opacity: 0.75,
    },
} as const;

export const light = createTheme({
    typography,
    palette: {
        mode: 'light',
        primary: lightConfig.primary,
        secondary: lightConfig.secondary,
        error: lightConfig.error,
        success: lightConfig.success,
        warning: lightConfig.warning,
        offline: lightConfig.offline,
        background: lightConfig.background,
        searchBar: lightConfig.searchBar,
    },
    components: {
        MuiAppBar: {
            styleOverrides: {
                root: ({ theme }) => ({
                    backgroundColor: theme.palette.background.paper,
                    color: theme.palette.text.primary,
                    boxShadow: theme.shadows[2],
                }),
            },
        },
        ...commonComponents,
    },
});

export const dark = createTheme({
    typography,
    palette: {
        mode: 'dark',
        primary: darkConfig.primary,
        secondary: darkConfig.secondary,
        error: darkConfig.error,
        success: darkConfig.success,
        warning: darkConfig.warning,
        offline: darkConfig.offline,
        background: darkConfig.background,
        searchBar: darkConfig.searchBar,
    },
    components: {
        ...commonComponents,
    },
});

export const globalCss = (theme: Theme) =>
    ({
        '*': { userSelect: 'none', scrollbarWidth: 'none' },
        'input, textarea, [contenteditable="true"], .MuiPickersSectionList-root, .MuiPickersSectionList-root *': {
            userSelect: 'text',
            WebkitUserSelect: 'text',
        },
        'input::placeholder, textarea::placeholder': inputPlaceholder,
        '.MuiPickersSectionList-sectionContent[aria-valuetext="Empty"]': { color: INPUT_HINT_COLOR },
        '*::-webkit-scrollbar': { display: 'none' },
        '::selection': { backgroundColor: 'var(--app-selection)' },
        '[draggable="true"]': { WebkitTouchCallout: 'none' },
        'html, body': {
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
        },
        html: {
            touchAction: 'manipulation',
            '--app-selection': alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.45 : 0.33),
            '--app-input-hint': theme.palette.text.secondary,
        },
        body: { touchAction: 'pan-x pan-y' },
        [TOUCH_DEVICE_MEDIA_QUERY]: { html: { '--bottom-nav-touch-padding': `${BOTTOM_NAV_TOUCH_PADDING_PX}px` } },
    }) as const;
