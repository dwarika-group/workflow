import { failureMessage } from 'services/apiClient';
import type { ToastContextValue } from 'providers/ToastProvider/ToastProvider.types';
import { getCurrentPlace, type Place } from 'utils/geolocation';

export async function captureStepPlace(
    recordsLocation: boolean,
    enqueue: ToastContextValue['enqueue'],
): Promise<{ place: Place | undefined } | null> {
    if (!recordsLocation) return { place: undefined };
    try {
        return { place: await getCurrentPlace() };
    } catch (error) {
        enqueue({ message: failureMessage(error, 'Failed to get location') });
        return null;
    }
}
