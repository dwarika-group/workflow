export interface UploadDialogProps {
    isOpen: boolean;
    left: number;
    onUpload: (files: File[]) => void;
    onCancel: () => void;
}
