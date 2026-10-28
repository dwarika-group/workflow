export function getDefaultTime<T extends { value: string; label: string }>(
    options: readonly T[],
    preferred = '09:00',
): string | null {
    return options.some((o) => o.value === preferred) ? preferred : (options[0]?.value ?? null);
}
