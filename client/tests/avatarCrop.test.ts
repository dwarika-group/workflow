import { describe, expect, it } from 'vitest';
import {
    CENTERED_PHOTO,
    getPhotoCrop,
    movePhoto,
    zoomPhotoAt,
} from 'features/employees/dialog/Main/AvatarCropDialog.model';

describe('avatar crop', () => {
    it('starts with the largest centered square for landscape and portrait photos', () => {
        expect(getPhotoCrop({ width: 1200, height: 800 }, 1, CENTERED_PHOTO)).toEqual({
            size: 800,
            left: 200,
            top: 0,
        });
        expect(getPhotoCrop({ width: 800, height: 1200 }, 1, CENTERED_PHOTO)).toEqual({
            size: 800,
            left: 0,
            top: 200,
        });
    });

    it('moves relative to the displayed crop and keeps the square inside the photo', () => {
        const photo = { width: 1200, height: 800 };
        const moved = movePhoto(photo, 2, CENTERED_PHOTO, { x: 0.25, y: -0.125 });
        expect(getPhotoCrop(photo, 2, moved)).toEqual({ size: 400, left: 300, top: 250 });

        const edge = movePhoto(photo, 2, CENTERED_PHOTO, { x: 5, y: -5 });
        expect(getPhotoCrop(photo, 2, edge)).toEqual({ size: 400, left: 0, top: 400 });
        const back = movePhoto(photo, 2, edge, { x: -0.125, y: 0.125 });
        expect(getPhotoCrop(photo, 2, back)).toEqual({ size: 400, left: 50, top: 350 });
    });
    it('keeps the image point under a pinch as the midpoint moves', () => {
        const photo = { width: 1200, height: 800 };
        const before = { x: 0.25, y: 0.5 };
        const after = { x: 0.5, y: 0.5 };
        const moved = zoomPhotoAt(photo, CENTERED_PHOTO, 1, 2, before, after);
        expect(getPhotoCrop(photo, 2, moved)).toEqual({ size: 400, left: 200, top: 200 });
    });
});
