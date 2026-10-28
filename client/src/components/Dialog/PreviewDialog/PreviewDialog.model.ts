import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';

export const PDF_TARGET_HEIGHT = 720;
export const MAP_ZOOM = 16;

export function printFile(file: ResolvedPreviewFile) {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    iframe.src = file.src;

    const cleanup = () => iframe.remove();
    iframe.onload = () => {
        const win = iframe.contentWindow;
        if (!win) {
            cleanup();
            return;
        }
        win.addEventListener('afterprint', cleanup);
        win.focus();
        win.print();
    };
    document.body.appendChild(iframe);
}
