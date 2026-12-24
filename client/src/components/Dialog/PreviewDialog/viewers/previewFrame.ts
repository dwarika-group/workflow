import type { SxProps, Theme } from '@mui/material/styles';

export const PREVIEW_FRAME_SX: SxProps<Theme> = {
    position: 'relative',
    height: '100%',
    width: '100%',
    flexShrink: 0,
    borderRadius: 1,
    overflow: 'hidden',
    bgcolor: 'action.hover',
};

export const PREVIEW_SCROLL_SX: SxProps<Theme> = {
    ...PREVIEW_FRAME_SX,
    overflow: 'auto',
};

const SAFE_LINK = /^(https?:|mailto:|tel:|#)/i;

export const neutralizeLinks = (root: ParentNode): void => {
    root.querySelectorAll('a').forEach((link) => {
        const href = link.getAttribute('href') ?? '';
        if (!SAFE_LINK.test(href.trim())) link.removeAttribute('href');
        else if (!href.startsWith('#')) {
            link.setAttribute('target', '_blank');
            link.setAttribute('rel', 'noopener noreferrer');
        }
    });
    root.querySelectorAll('script, iframe, object, embed').forEach((node) => node.remove());
};
