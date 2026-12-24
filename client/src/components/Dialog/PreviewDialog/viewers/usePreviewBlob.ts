import { useEffect, useState } from 'react';

type BlobState = { src: string; blob: Blob | null; error: boolean };

export function usePreviewBlob(src: string): { blob: Blob | null; error: boolean } {
    const [state, setState] = useState<BlobState>({ src, blob: null, error: false });

    useEffect(() => {
        let cancelled = false;
        fetch(src)
            .then((response) => {
                if (!response.ok) throw new Error('Failed to load file');
                return response.blob();
            })
            .then((blob) => {
                if (!cancelled) setState({ src, blob, error: false });
            })
            .catch(() => {
                if (!cancelled) setState({ src, blob: null, error: true });
            });
        return () => {
            cancelled = true;
        };
    }, [src]);

    return state.src === src ? state : { blob: null, error: false };
}
