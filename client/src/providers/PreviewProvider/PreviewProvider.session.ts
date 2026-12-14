import type { PreviewBinding, PreviewFile, PreviewSource, ResolvedPreviewFile } from './PreviewProvider.types';

export const MIN_OPEN_MS = 1000;

export interface PreviewSession {
    key: string | null;
    owner: string | null;
    source: PreviewSource;
    readyAt: number;
}

export type PreviewOwners = Map<string, PreviewSource>;

const firstSource = (owners: PreviewOwners | undefined): [string, PreviewSource] | undefined =>
    owners?.entries().next().value;

export const openSession = (
    source: PreviewSource,
    binding: PreviewBinding | undefined,
    owners: PreviewOwners | undefined,
    now: number,
): PreviewSession => {
    const readyAt = now + MIN_OPEN_MS;
    if (!binding) return { key: null, owner: null, source, readyAt };
    const live = binding.owner ? undefined : firstSource(owners);
    return { key: binding.key, owner: binding.owner ?? live?.[0] ?? null, source: live?.[1] ?? source, readyAt };
};

export const followPublishedSource = (
    session: PreviewSession | null,
    { key, owner }: Required<PreviewBinding>,
    source: PreviewSource,
): PreviewSession | null =>
    session && session.key === key && (session.owner === null || session.owner === owner)
        ? { ...session, owner, source }
        : null;

export const followWithdrawnSource = (
    session: PreviewSession | null,
    { key, owner }: Required<PreviewBinding>,
    remaining: PreviewOwners | undefined,
): PreviewSession | null => {
    if (!session || session.key !== key || session.owner !== owner) return null;
    const successor = firstSource(remaining);
    return successor
        ? { ...session, owner: successor[0], source: successor[1] }
        : {
              ...session,
              owner: null,
              source: {
                  files: session.source.files,
                  ...(session.source.itemBinding && { itemBinding: session.source.itemBinding }),
              },
          };
};

export const rekeySession = (
    session: PreviewSession | null,
    fromKey: string,
    toKey: string,
    owners: PreviewOwners | undefined,
): PreviewSession | null => {
    if (!session || session.key !== fromKey) return null;
    const successor = firstSource(owners);
    if (successor) return { ...session, key: toKey, owner: successor[0], source: successor[1] };
    const binding = session.source.itemBinding;
    const source = binding ? { ...session.source, itemBinding: binding.rebind(toKey) } : session.source;
    return { ...session, key: toKey, owner: null, source };
};

export const orderPreviewFiles = (files: PreviewFile[]): PreviewFile[] => [
    ...files.filter((f) => f.location),
    ...files.filter((f) => !f.location),
];

export const previewReuseKey = (file: PreviewFile): string | null => {
    if (file.blob) return null;
    if (file.location) return `location:${file.location.lat},${file.location.lng}`;
    return file.url ? `url:${file.url}` : null;
};

export const isSamePreviewFile = (a: PreviewFile, b: PreviewFile): boolean =>
    a.blob ? a.blob === b.blob : previewReuseKey(a) !== null && previewReuseKey(a) === previewReuseKey(b);

export const releasePreviewFiles = (files: ResolvedPreviewFile[], kept: ResolvedPreviewFile[]): void => {
    const keptSources = new Set(kept.map((file) => file.src));
    const keptDocuments = new Set(kept.map((file) => file.pdf));
    files.forEach((file) => {
        if (file.revoke && !keptSources.has(file.src)) URL.revokeObjectURL(file.src);
        if (file.pdf && !keptDocuments.has(file.pdf)) void file.pdf.loadingTask.destroy().catch(() => {});
    });
};
