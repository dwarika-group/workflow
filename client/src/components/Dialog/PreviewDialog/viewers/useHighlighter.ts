import { useEffect, useState } from 'react';
import { loadHighlighter } from './codeHighlight';

type Highlighter = Awaited<ReturnType<typeof loadHighlighter>>;

export function useHighlighter(): Highlighter | null {
    const [lowlight, setLowlight] = useState<Highlighter | null>(null);
    useEffect(() => {
        let active = true;
        loadHighlighter()
            .then((loaded) => {
                if (active) setLowlight(loaded);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);
    return lowlight;
}
