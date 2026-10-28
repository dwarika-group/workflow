import { useEffect, useState } from 'react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function usePdfPageThumbnail(url?: string): string | undefined {
    const [thumbnail, setThumbnail] = useState<string | undefined>(undefined);

    useEffect(() => {
        if (!url) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setThumbnail(undefined);
            return;
        }
        let cancelled = false;
        setThumbnail(undefined);

        getDocument({ url })
            .promise.then((pdf) => pdf.getPage(1))
            .then((page) => {
                if (cancelled) return;
                const unscaled = page.getViewport({ scale: 1 });
                const viewport = page.getViewport({ scale: 176 / unscaled.height });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                return page.render({ canvas, viewport }).promise.then(() => {
                    if (!cancelled) setThumbnail(canvas.toDataURL('image/png'));
                });
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [url]);

    return thumbnail;
}
