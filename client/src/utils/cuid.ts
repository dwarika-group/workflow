const BASE36_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

const toBase36 = (n: number, length: number): string =>
    Math.abs(Math.floor(n)).toString(36).padStart(length, '0').slice(-length);

const randomBase36 = (length: number): string => {
    let out = '';
    for (let i = 0; i < length; i++) out += BASE36_ALPHABET[Math.floor(Math.random() * BASE36_ALPHABET.length)];
    return out;
};

const fingerprint = randomBase36(4);
let counter = Math.floor(Math.random() * 36 ** 4);

export function newCuid(): string {
    counter = (counter + 1) % 36 ** 4;
    return `c${toBase36(Date.now(), 8)}${toBase36(counter, 4)}${fingerprint}${randomBase36(8)}`;
}
