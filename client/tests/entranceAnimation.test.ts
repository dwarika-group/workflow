import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, sep } from 'path';
import { describe, expect, it } from 'vitest';
import { ENTRANCE_ANIMATION, getEntranceAnimationSx, getStaggerDelay } from 'components/ContentCard/ContentCard.model';

const SRC = join(__dirname, '../src');
const IMPORTS_FADE_UP = /import\s*\{[^}]*\bfadeUp\b[^}]*\}\s*from\s*'config\/theme'/;

const ALLOWED_FADE_UP_FILES = [
    'config/theme.ts',
    'components/ContentCard/ContentCard.model.ts',
    'providers/ToastProvider/ToastStack.tsx',
];

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return sourceFiles(path);
        return /\.(ts|tsx)$/.test(name) ? [path] : [];
    });
}

describe('entrance animation', () => {
    it('is the same fade up, duration and easing for every list entrance', () => {
        expect(ENTRANCE_ANIMATION).toMatch(/0\.28s ease-out both$/);
        expect(getEntranceAnimationSx(0).animation).toBe(ENTRANCE_ANIMATION);
        expect(getEntranceAnimationSx(37).animation).toBe(ENTRANCE_ANIMATION);
    });

    it('staggers neighbours by 7.5ms and starts over every twelve', () => {
        expect(getStaggerDelay(0)).toBe(0);
        expect(getStaggerDelay(1)).toBe(7.5);
        expect(getStaggerDelay(11)).toBe(82.5);
        expect(getStaggerDelay(12)).toBe(0);
        expect(getStaggerDelay(25)).toBe(7.5);
        expect(getEntranceAnimationSx(3).animationDelay).toBe('22.5ms');
    });

    it('does not delay an entrance that has no position', () => {
        expect(getStaggerDelay(undefined)).toBe(0);
        expect(getEntranceAnimationSx().animationDelay).toBe('0ms');
    });

    it('is declared once: nothing else in the app builds its own fade up', () => {
        const offenders = sourceFiles(SRC)
            .filter((file) => IMPORTS_FADE_UP.test(readFileSync(file, 'utf8')))
            .map((file) => relative(SRC, file).split(sep).join('/'))
            .filter((file) => !ALLOWED_FADE_UP_FILES.includes(file));
        expect(offenders).toEqual([]);
    });
});
