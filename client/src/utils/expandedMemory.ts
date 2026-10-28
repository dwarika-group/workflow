const remembered = new Map<string, boolean>();

const keyOf = (ownerId: string, scope: string, id: string) => `${ownerId}:${scope}:${id}`;

export const getRememberedExpanded = (ownerId: string, scope: string, id: string): boolean | undefined =>
    remembered.get(keyOf(ownerId, scope, id));

export const rememberExpanded = (ownerId: string, scope: string, id: string, expanded: boolean): void => {
    remembered.set(keyOf(ownerId, scope, id), expanded);
};
