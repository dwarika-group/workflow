import { useRef, useState } from 'react';
import type { DragEvent } from 'react';

const carriesFiles = (event: DragEvent) =>
    Array.from(event.dataTransfer.items).some((item) => item.kind === 'file' && item.type !== '');

const droppedFiles = (event: DragEvent): File[] =>
    Array.from(event.dataTransfer.items)
        .filter((item) => item.kind === 'file' && !item.webkitGetAsEntry()?.isDirectory)
        .map((item) => item.getAsFile())
        .filter((file): file is File => !!file);

export function useFileDrop(enabled: boolean, onDrop: (files: File[]) => void) {
    const depthRef = useRef(0);
    const [isOver, setIsOver] = useState(false);

    const accepts = (event: DragEvent) => enabled && carriesFiles(event);

    const handlers = {
        onDragEnter: (event: DragEvent) => {
            if (!accepts(event)) return;
            event.preventDefault();
            depthRef.current += 1;
            setIsOver(true);
        },
        onDragOver: (event: DragEvent) => {
            if (!accepts(event)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
        },
        onDragLeave: (event: DragEvent) => {
            if (!accepts(event)) return;
            depthRef.current = Math.max(0, depthRef.current - 1);
            if (depthRef.current === 0) setIsOver(false);
        },
        onDrop: (event: DragEvent) => {
            if (!accepts(event)) return;
            event.preventDefault();
            depthRef.current = 0;
            setIsOver(false);
            const files = droppedFiles(event);
            if (files.length) onDrop(files);
        },
    };

    return { isDropping: enabled && isOver, dropHandlers: handlers };
}
