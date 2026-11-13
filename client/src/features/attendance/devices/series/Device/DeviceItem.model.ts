import { shortenText } from 'utils/name';

export const COUNTRY_CHIP_MAX_CHARS = 10;

export const countryChip = (name: string): { label: string; tooltip?: string } => {
    const label = shortenText(name, COUNTRY_CHIP_MAX_CHARS);
    return label === name ? { label } : { label, tooltip: name };
};
