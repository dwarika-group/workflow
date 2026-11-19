export interface RestrictDialogProps {
    isOpen: boolean;
    message: string;
    releasedAt: Date | null;
    onBack?: () => void;
    onExhaust?: () => void;
}
