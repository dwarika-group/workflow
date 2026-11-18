import { createTheme } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import { keyframes } from '@mui/system';
import '@mui/x-date-pickers/themeAugmentation';
import React from 'react';
import PersonOutlineTwoToneIcon from '@mui/icons-material/PersonOutlineTwoTone';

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
    error: { light: '#ef9a9a', main: '#e53935', dark: '#c62828', contrastText: '#ffffff' },
    success: { light: '#4caf50', main: '#2e7d32', dark: '#1b5e20', contrastText: '#ffffff' },
    warning: { light: '#c5b072', main: '#947e3d', dark: '#5e5027', contrastText: '#1a1400' },
    offline: { main: '#9e9e9e' },
    background: { default: '#c4d4d3', paper: '#e2eeec' },
    searchBar: { background: '#c4d4d3', backgroundHover: '#c4d4d3' },
};

const DEFAULT_DARK_CONFIG: ModePalette = {
    primary: { light: '#52b39a', main: '#52b39a', dark: '#3a9080', contrastText: '#ffffff' },
    secondary: { light: '#b1d6e5', main: '#67bed9', dark: '#3a9db8', contrastText: '#ffffff' },
    error: { light: '#ef9a9a', main: '#e57373', dark: '#c0392b', contrastText: '#ffffff' },
    success: { light: '#81c784', main: '#66bb6a', dark: '#388e3c', contrastText: '#000000' },
    warning: { light: '#d2c499', main: '#b39b52', dark: '#806e38', contrastText: '#1a1400' },
    offline: { main: '#9e9e9e' },
    background: { default: '#0e1b22', paper: '#132530' },
    searchBar: { background: '#132530', backgroundHover: '#132530' },
};

const lightConfig = DEFAULT_LIGHT_CONFIG;
const darkConfig = DEFAULT_DARK_CONFIG;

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

export const APP_SPACING = { xs: 1.5, sm: 1.5 } as const;

const MuiPickersOutlinedInput = {
    styleOverrides: {
        root: ({ theme }: { theme: Theme }) => ({
            '&.Mui-disabled *': {
                color: theme.palette.text.disabled,
            },
        }),
    },
};

const MuiAutocomplete = {
    styleOverrides: {
        popper: ({ theme }: { theme: Theme }) => ({
            zIndex: theme.zIndex.snackbar + 2,
        }),
    },
};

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
        MuiAutocomplete,
        MuiAvatar,
        MuiPickersOutlinedInput,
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
        MuiAutocomplete,
        MuiAvatar,
        MuiPickersOutlinedInput,
    },
});

export const globalCss = {
    '*': { userSelect: 'none', scrollbarWidth: 'none' },
    '*::-webkit-scrollbar': { display: 'none' },
    '[draggable="true"]': { WebkitTouchCallout: 'none' },
    'html, body': {
        WebkitFontSmoothing: 'antialiased',
        MozOsxFontSmoothing: 'grayscale',
    },
    html: { touchAction: 'manipulation' },
    body: { touchAction: 'pan-x pan-y' },
} as const;
