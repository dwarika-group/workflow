import { useLayoutEffect } from 'react';
import Box from '@mui/material/Box';
import Portal from '@mui/material/Portal';
import { useTheme } from '@mui/material/styles';
import { useIsDesktop } from 'hooks/useResponsive';
import { ANDROID_NAVIGATION_INSET, appBarBackground } from './LayoutProvider.model';

export function MobileStatusBar({ appBarVisible = false }: { appBarVisible?: boolean }) {
    const theme = useTheme();
    const isDesktop = useIsDesktop();
    const { mode, background } = theme.palette;
    const color = appBarVisible ? appBarBackground(theme) : background.default;

    useLayoutEffect(() => {
        if (isDesktop) return;

        const meta = document.querySelector<HTMLMetaElement>(
            `meta[name="theme-color"][media="(prefers-color-scheme: ${mode})"]`,
        );
        if (!meta) return;

        meta.content = color;
        return () => {
            meta.content = background.default;
        };
    }, [isDesktop, mode, color, background.default]);

    if (isDesktop) return null;

    return (
        <Portal>
            <Box
                aria-hidden
                sx={{
                    position: 'fixed',
                    inset: '0 0 auto',
                    // A solid top edge above auth dialogs lets WebKit sample the new color on lock.
                    height: 12,
                    bgcolor: color,
                    pointerEvents: 'none',
                    zIndex: appBarVisible ? theme.zIndex.appBar : theme.zIndex.tooltip + 2,
                }}
            />
            <Box
                aria-hidden
                sx={{
                    position: 'fixed',
                    inset: 'auto 0 0',
                    height: ANDROID_NAVIGATION_INSET,
                    bgcolor: appBarVisible ? background.paper : background.default,
                    pointerEvents: 'none',
                    zIndex: theme.zIndex.tooltip + 2,
                }}
            />
        </Portal>
    );
}
