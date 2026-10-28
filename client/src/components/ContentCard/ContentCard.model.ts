import type { Theme } from '@mui/material';
import { fadeUp } from 'config/theme';
import type { ContentCardChip, ContentCardChipInput } from './ContentCard.types';

export const CARD_MIN_WIDTH = 385;
export const CARD_SHADOW = 2;
export const CARD_SHADOW_HOVER = 4;
export const CARD_TRANSITION = 'box-shadow 0.15s';
export const ENTRANCE_ANIMATION = `${fadeUp} 0.28s ease-out both`;

export function getStaggerDelay(index?: number): number {
    return index === undefined ? 0 : Math.min((index % 12) * 7.5, 3000);
}

export function getEntranceAnimationSx(index?: number) {
    return { animation: ENTRANCE_ANIMATION, animationDelay: `${getStaggerDelay(index)}ms` } as const;
}

export const AVATAR_SX = {
    width: 36,
    height: 36,
    bgcolor: 'primary.main',
    color: 'primary.contrastText',
    fontWeight: 700,
    fontSize: '0.875rem',
    flexShrink: 0,
} as const;

const toChip = (input: ContentCardChipInput): ContentCardChip =>
    typeof input === 'object' ? input : { label: String(input) };

export function normalizeChips(chip?: ContentCardChipInput | ContentCardChipInput[]): ContentCardChip[] {
    if (!chip && chip !== 0) return [];
    const list = Array.isArray(chip) ? chip : [chip];
    return list.map(toChip).filter((c) => !!c.label);
}

export function secondaryTypographySx(lines: number = 1, fitContent: boolean = false) {
    if (lines <= 1) {
        return { m: 0, ...(fitContent && { width: 'fit-content' }) } as const;
    }
    return {
        m: 0,
        display: '-webkit-box',
        WebkitLineClamp: lines,
        WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        minHeight: (theme: Theme) => `calc(${theme.typography.caption.lineHeight} * ${lines}em)`,
    } as const;
}
