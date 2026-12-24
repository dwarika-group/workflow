import { useEffect, useState } from 'react';

export const TEXT_PREVIEW_MAX = 2 * 1024 * 1024;

export function useBlobText(blob: Blob | null): { text: string | null; truncated: boolean } {
    const [state, setState] = useState<{ blob: Blob | null; text: string | null }>({ blob: null, text: null });

    useEffect(() => {
        if (!blob) return;
        let cancelled = false;
        void blob
            .slice(0, TEXT_PREVIEW_MAX)
            .text()
            .then((text) => {
                if (!cancelled) setState({ blob, text });
            });
        return () => {
            cancelled = true;
        };
    }, [blob]);

    return { text: state.blob === blob ? state.text : null, truncated: !!blob && blob.size > TEXT_PREVIEW_MAX };
}
