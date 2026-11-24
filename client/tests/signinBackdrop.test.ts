import { describe, it, expect } from 'vitest';
import {
    BACKDROP_FADE_MS,
    BACKDROP_PHOTOS,
    BACKDROP_SLIDE_MS,
    backdropAnimation,
    orderBackdropPhotos,
} from 'components/Dialog/SigninDialog/SigninDialog.model';

const photoNumber = (url: string) => Number(/(\d+)\.jpg/.exec(url)?.[1]);

describe('signin backdrop slideshow', () => {
    it('orders photos by their number, so 10.jpg comes after 9.jpg', () => {
        expect(
            orderBackdropPhotos({
                './backdrop/10.jpg': '/10',
                './backdrop/2.jpg': '/2',
                './backdrop/1.jpg': '/1',
                './backdrop/9.jpg': '/9',
            }),
        ).toEqual(['/1', '/2', '/9', '/10']);
    });

    it('loads every photo in the backdrop folder in number order', () => {
        const numbers = BACKDROP_PHOTOS.map(photoNumber);

        expect(numbers.length).toBeGreaterThan(1);
        expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    });

    it('gives each photo a 3 second turn and opens on the first photo fully shown', () => {
        const cycle = `${BACKDROP_PHOTOS.length * BACKDROP_SLIDE_MS}ms`;

        expect(BACKDROP_SLIDE_MS).toBe(3000);
        expect(backdropAnimation(0)).toContain(`${cycle} ease-in-out -${BACKDROP_FADE_MS}ms infinite`);
        expect(backdropAnimation(1)).toContain(
            `${cycle} ease-in-out ${BACKDROP_SLIDE_MS - BACKDROP_FADE_MS}ms infinite`,
        );
    });
});
