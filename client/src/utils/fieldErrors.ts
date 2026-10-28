export function flattenFieldErrors(fieldErrors: Record<string, string[]> | undefined | null): Record<string, string> {
    const result: Record<string, string> = {};
    for (const [path, messages] of Object.entries(fieldErrors ?? {})) {
        if (messages[0]) result[path] = messages[0];
    }
    return result;
}

export function fieldErrorProps(
    serverErrors: Partial<Record<string, string>> | undefined,
    key: string,
    localError: boolean,
    fallbackMessage: string,
): { error: boolean; helperText: string } {
    const serverMessage = serverErrors?.[key];
    return {
        error: localError || !!serverMessage,
        helperText: serverMessage ?? (localError ? fallbackMessage : ''),
    };
}
