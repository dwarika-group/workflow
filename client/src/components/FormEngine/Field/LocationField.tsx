import { useState } from 'react';
import { InputAdornment, TextField } from '@mui/material';
import MyLocationIcon from '@mui/icons-material/MyLocationTwoTone';
import CloseIcon from '@mui/icons-material/CloseTwoTone';
import { TooltipButton } from 'components';
import { getCurrentCoordinates, getPlaceNames, type PlaceNames } from 'utils/geolocation';
import { DEFAULT_LOCATION_PARTS } from '@shared/form-location';
import type { FormFieldConfig, FieldValue } from '../FormEngine.types';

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
            let names: PlaceNames = { city: '', area: '' };
            if (parts.area || parts.city) {
                names = await getPlaceNames({ lat, lng });
                if ((parts.city && !names.city) || (parts.area && !names.area))
                    throw new Error('Location details are not available.');
            }
            onChange([
                parts.coordinates ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : '',
                parts.city ? names.city : '',
                parts.area ? names.area : '',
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
            disabled
            error={!!(error || captureError)}
            helperText={captureError || error}
            slotProps={{
                input: {
                    endAdornment: (
                        <InputAdornment position="end">
                            {display && (
                                <TooltipButton
                                    label="Clear"
                                    disabled={disabled || loading}
                                    onClick={() => {
                                        setCaptureError('');
                                        onChange('');
                                    }}
                                >
                                    <CloseIcon fontSize="inherit" />
                                </TooltipButton>
                            )}
                            <TooltipButton label="Geolocate" disabled={disabled || loading} onClick={capture}>
                                <MyLocationIcon fontSize="inherit" />
                            </TooltipButton>
                        </InputAdornment>
                    ),
                },
            }}
        />
    );
}
