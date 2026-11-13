export const getFirstName = (fullName: string): string => fullName.split(' ')[0];

export const shortenText = (text: string, maxChars: number): string =>
    text.length > maxChars ? `${text.slice(0, maxChars).trimEnd()}…` : text;
