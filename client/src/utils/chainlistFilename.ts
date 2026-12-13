export const chainlistFilenameFromUrl = (url: string): string | undefined =>
    url.match(/(?:^|\/)(\d{26}\.(?:webp|pdf))(?:\/show)?(?:[?#].*)?$/)?.[1];
