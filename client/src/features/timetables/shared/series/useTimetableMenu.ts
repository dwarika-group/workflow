import { useRowMenu } from 'components';

export function useTimetableMenu(pendingIds?: Set<string>) {
    const { menu, openMenu, closeMenu, setAnchor } = useRowMenu(pendingIds);

    const runModify = <T>(id: T, onModify: (id: T) => void) => {
        closeMenu();
        onModify(id);
    };

    return { menu, openMenu, closeMenu, setAnchor, runModify };
}
