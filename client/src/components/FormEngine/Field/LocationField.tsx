import { useState } from 'react';
import { InputAdornment, TextField } from '@mui/material';
import MyLocationIcon from '@mui/icons-material/MyLocationTwoTone';
import CloseIcon from '@mui/icons-material/CloseTwoTone';
import { TooltipButton } from 'components';
import { getCurrentCoordinates } from 'utils/geolocation';
import { DEFAULT_LOCATION_PARTS } from '@shared/form-location';
import type { FormFieldConfig, FieldValue } from '../FormEngine.types';

type LocationNames = { city?: string; locality?: string };

export function LocationField({
    field,
    value,
    disabled,
    error,
    onChange,
}: {
    field: FormFieldConfig;
    value: FieldValue;
    disabled: boolean;
    error: string;
    onChange: (value: FieldValue) => void;
}) {
    const [loading, setLoading] = useState(false);
    const [captureError, setCaptureError] = useState('');
    const [coordinates, city, area] = Array.isArray(value) ? value : [];
    const display = area || city || coordinates || '';

    const capture = async () => {
        setLoading(true);
        setCaptureError('');
        try {
            const { lat, lng } = await getCurrentCoordinates();
            const parts = field.location_parts ?? DEFAULT_LOCATION_PARTS;
            let names: LocationNames = {};
            if (parts.area || parts.city) {
                const query = new URLSearchParams({
                    latitude: String(lat),
                    longitude: String(lng),
                    localityLanguage: 'en',
                });
                const response = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`, {
                    signal: AbortSignal.timeout(10000),
                });
                if (!response.ok) throw new Error('Location details are not available.');
                names = (await response.json()) as LocationNames;
                if ((parts.city && !names.city) || (parts.area && !names.locality))
                    throw new Error('Location details are not available.');
            }
            onChange([
                parts.coordinates ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : '',
                parts.city ? (names.city?.slice(0, 100) ?? '') : '',
                parts.area ? (names.locality?.slice(0, 100) ?? '') : '',
            ]);
        } catch (failure) {
            setCaptureError(
                failure instanceof Error && failure.name === 'Error' ? failure.message : 'Location is not available.',
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <TextField
            fullWidth
            label={field.label}
            required={field.required}
            value={display}
            placeholder="Use current location"
            disabled={disabled}
            error={!!(error || captureError)}
            helperText={captureError || error}
            slotProps={{
                input: {
                    readOnly: true,
                    endAdornment: (
                        <InputAdornment position="end">
                            {display && (
                                <TooltipButton
                                    label="Clear location"
                                    disabled={disabled || loading}
                                    onClick={() => {
                                        setCaptureError('');
                                        onChange('');
                                    }}
                                >
                                    <CloseIcon fontSize="inherit" />
                                </TooltipButton>
                            )}
                            <TooltipButton
                                label="Use current location"
                                disabled={disabled || loading}
                                onClick={capture}
                            >
                                <MyLocationIcon fontSize="inherit" />
                            </TooltipButton>
                        </InputAdornment>
                    ),
                },
            }}
        />
    );
}
