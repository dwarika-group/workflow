import { useState } from 'react';
import { OptionPicker, FieldRow } from 'components';
import { UNIT_OPTIONS, VALUE_OPTIONS, toMinutes, fromMinutes } from '../duration';
import type { DurationUnit } from '../duration';
import type { FormFieldConfig } from '../FormEngine.types';

export interface DurationFieldProps {
    field: FormFieldConfig;
    value: string;
    error: string;
    disabled?: boolean;
    onChange: (minutes: string) => void;
}

export function DurationField({ field, value, error, disabled, onChange }: DurationFieldProps) {
    const initial = value !== '' ? fromMinutes(Number(value)) : null;
    const [unit, setUnit] = useState<DurationUnit>(initial?.unit ?? 'HOURS');
    const [amount, setAmount] = useState<number | null>(initial?.value ?? null);

    const handleUnitChange = (nextUnit: DurationUnit) => {
        setUnit(nextUnit);
        setAmount(null);
        onChange('');
    };

    const handleAmountChange = (nextAmount: number | null) => {
        setAmount(nextAmount);
        onChange(nextAmount === null ? '' : String(toMinutes(unit, nextAmount)));
    };

    return (
        <FieldRow sx={{ flex: 1, minWidth: 0 }}>
            <OptionPicker
                fullWidth
                options={UNIT_OPTIONS}
                value={unit}
                onChange={handleUnitChange}
                label={`${field.label} Unit`}
                required={field.required === true}
                disabled={disabled}
            />
            <OptionPicker<number>
                fullWidth
                options={VALUE_OPTIONS[unit]}
                value={amount}
                onChange={handleAmountChange}
                label={field.label}
                required={field.required === true}
                disabled={disabled}
                error={!!error}
                helperText={error}
            />
        </FieldRow>
    );
}
