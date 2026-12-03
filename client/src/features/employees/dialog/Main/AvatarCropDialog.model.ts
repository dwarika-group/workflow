export interface PhotoSize {
    width: number;
    height: number;
}

export interface PhotoPosition {
    x: number;
    y: number;
}

export const CENTERED_PHOTO: PhotoPosition = { x: 0.5, y: 0.5 };

const clamp = (value: number, limit: number): number => Math.max(0, Math.min(limit, value));

export function getPhotoCrop({ width, height }: PhotoSize, zoom: number, position: PhotoPosition) {
    const size = Math.min(width, height) / zoom;
    return {
        size,
        left: clamp(position.x * width - size / 2, width - size),
        top: clamp(position.y * height - size / 2, height - size),
    };
}

export function movePhoto(
    photo: PhotoSize,
    zoom: number,
    position: PhotoPosition,
    offset: PhotoPosition,
): PhotoPosition {
    const { size, left, top } = getPhotoCrop(photo, zoom, position);
    return {
        x: (clamp(left - offset.x * size, photo.width - size) + size / 2) / photo.width,
        y: (clamp(top - offset.y * size, photo.height - size) + size / 2) / photo.height,
    };
}

export function zoomPhotoAt(
    photo: PhotoSize,
    position: PhotoPosition,
    previousZoom: number,
    nextZoom: number,
    previousAnchor: PhotoPosition,
    nextAnchor = previousAnchor,
): PhotoPosition {
    const previous = getPhotoCrop(photo, previousZoom, position);
    const size = Math.min(photo.width, photo.height) / nextZoom;
    const left = previous.left + previousAnchor.x * previous.size - nextAnchor.x * size;
    const top = previous.top + previousAnchor.y * previous.size - nextAnchor.y * size;
    return {
        x: (clamp(left, photo.width - size) + size / 2) / photo.width,
        y: (clamp(top, photo.height - size) + size / 2) / photo.height,
    };
}

export async function cropAvatar(
    image: HTMLImageElement,
    file: File,
    { size, left, top }: ReturnType<typeof getPhotoCrop>,
): Promise<File> {
    const canvas = document.createElement('canvas');
    const outputSize = Math.max(1, Math.min(Math.round(size), 1080));
    canvas.width = outputSize;
    canvas.height = outputSize;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create the photo crop.');

    context.drawImage(image, left, top, size, size, 0, 0, outputSize, outputSize);
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
            (value) => (value ? resolve(value) : reject(new Error('Could not save the photo crop.'))),
            type,
            0.92,
        );
    });
    return new File([blob], file.name, { type: blob.type });
}
