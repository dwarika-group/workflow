export async function copyText(value: string): Promise<string | undefined> {
    if (!navigator.clipboard?.writeText) return 'Clipboard is not available';
    try {
        await navigator.clipboard.writeText(value);
    } catch {
        return 'Could not copy to clipboard';
    }
}
