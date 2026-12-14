export const FORM_PASSWORD_HEADER = 'X-Form-Password';
export const FORM_PASSWORD_MIN_CHARS = 5;
export const FORM_PASSWORD_MAX_CHARS = 300;
export const FORM_PASSWORD_PATTERN = /^[\x21-\x7E]+$/;

export const isValidFormPassword = (value: string): boolean =>
    value.length >= FORM_PASSWORD_MIN_CHARS &&
    value.length <= FORM_PASSWORD_MAX_CHARS &&
    FORM_PASSWORD_PATTERN.test(value);
