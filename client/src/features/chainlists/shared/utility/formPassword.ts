export const FORM_PASSWORD_HEADER = 'X-Form-Password';
export const FORM_PASSWORD_MIN_CHARS = 5;
export const FORM_PASSWORD_MAX_CHARS = 300;
export const FORM_PASSWORD_REQUIRED = 'Password is required.';

const FORM_PASSWORD_PATTERN = /^[\x21-\x7E]+$/;
const CAPITAL_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const SMALL_LETTERS = 'abcdefghijkmnpqrstuvwxyz';
const NUMBERS = '23456789';
const PASSWORD_CHARS = CAPITAL_LETTERS + SMALL_LETTERS + NUMBERS;

const randomIndex = (size: number): number => crypto.getRandomValues(new Uint32Array(1))[0]! % size;
const randomChar = (chars: string): string => chars[randomIndex(chars.length)]!;

export const generateFormPassword = (length = 10): string => {
    const chars = [
        randomChar(CAPITAL_LETTERS),
        randomChar(SMALL_LETTERS),
        randomChar(NUMBERS),
        ...Array.from({ length: length - 3 }, () => randomChar(PASSWORD_CHARS)),
    ];
    for (let i = chars.length - 1; i > 0; i--) {
        const j = randomIndex(i + 1);
        [chars[i], chars[j]] = [chars[j]!, chars[i]!];
    }
    return chars.join('');
};

export const isValidFormPassword = (value: string, minimumLength = FORM_PASSWORD_MIN_CHARS): boolean =>
    value.length >= minimumLength && value.length <= FORM_PASSWORD_MAX_CHARS && FORM_PASSWORD_PATTERN.test(value);

export const formPasswordHeaders = (password: string | null): Record<string, string> | undefined =>
    password ? { [FORM_PASSWORD_HEADER]: password } : undefined;
