export interface BlueprintDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onDiscontinue: (id: string) => void;
    hiddenRuleIds: Set<string>;
}
