import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useToastContext } from 'providers/ToastProvider';
import { uploadProblem } from './UploadDialog.model';
import type { UploadDialogProps } from './UploadDialog.types';

export function useUploadDialogViewModel({
    isOpen,
    left,
    onUpload,
}: Pick<UploadDialogProps, 'isOpen' | 'left' | 'onUpload'>) {
    const { enqueue } = useToastContext();
    const [files, setFiles] = useState<File[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (isOpen) setFiles([]);
    }, [isOpen]);

    const problem = uploadProblem(files, left);

    const openPicker = () => fileInputRef.current?.click();

    const handlePick = (event: ChangeEvent<HTMLInputElement>) => {
        const picked = Array.from(event.target.files ?? []);
        event.target.value = '';
        if (!picked.length) return;
        setFiles(picked);
        const pickedProblem = uploadProblem(picked, left);
        if (pickedProblem) enqueue({ message: pickedProblem, immediate: true });
    };

    const handleSave = () => {
        if (!files.length || problem) return;
        onUpload(files);
    };

    return { files, problem, fileInputRef, openPicker, handlePick, handleSave };
}
