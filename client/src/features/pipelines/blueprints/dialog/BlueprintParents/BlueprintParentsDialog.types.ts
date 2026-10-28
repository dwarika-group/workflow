export interface BlueprintParentItem {
    id: string;
    name: string;
}

export interface BlueprintParentsDialogProps {
    isOpen: boolean;
    title: string;
    items: BlueprintParentItem[];
    onClose: () => void;
}
