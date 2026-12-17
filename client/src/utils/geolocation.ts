export interface Coordinates {
    lat: number;
    lng: number;
}

export interface PlaceNames {
    city: string;
    area: string;
}

export type Place = Coordinates & PlaceNames;

export function getCurrentCoordinates(): Promise<Coordinates> {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error('Location is not available in this browser'));
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
            (error) => {
                if (error.code === error.PERMISSION_DENIED) reject(new Error('Location access denied'));
                else if (error.code === error.TIMEOUT) reject(new Error('Location request timed out'));
                else reject(new Error('Location is not available'));
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
        );
    });
}

export async function getPlaceNames({ lat, lng }: Coordinates): Promise<PlaceNames> {
    const query = new URLSearchParams({ latitude: String(lat), longitude: String(lng), localityLanguage: 'en' });
    const response = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`, {
        signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Location details are not available.');
    const names = (await response.json()) as { city?: string; locality?: string };
    return { city: names.city?.slice(0, 100) ?? '', area: names.locality?.slice(0, 100) ?? '' };
}

export async function getCurrentPlace(): Promise<Place> {
    const coordinates = await getCurrentCoordinates();
    const names = await getPlaceNames(coordinates).catch(() => ({ city: '', area: '' }));
    return { ...coordinates, ...names };
}
