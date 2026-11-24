export interface RestrictDialogProps {
    isOpen: boolean;
    message: string;
    releasedAt: Date | null;
    onExhaust?: () => void;
}
