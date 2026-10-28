export function readTabId<T extends string>(tabs: readonly { id: T }[], stored: string): T {
    return (tabs.find((t) => t.id === stored)?.id ?? tabs[0].id) as T;
}
