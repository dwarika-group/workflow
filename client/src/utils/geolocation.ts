export interface Coordinates {
    lat: number;
    lng: number;
}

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
