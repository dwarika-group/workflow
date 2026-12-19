import { matchesSearch, searchKeywords } from 'utils/searchKeywords';
import { forwardRef, memo } from 'react';
import type { ComponentProps } from 'react';
import { Autocomplete, Box, Checkbox, Chip, IconButton, TextField, Typography } from '@mui/material';
import type { AutocompleteRenderGroupParams } from '@mui/material/Autocomplete';
import { EmployeeAvatar, TooltipButton } from 'components';
import { useProtectedFile } from 'hooks/useProtectedFile';
import type { Employee } from 'providers/EmployeeProvider';
import { useEmployeePickerViewModel } from './EmployeePicker.viewmodel';
import { isOptionDisabled, toggleGroupEmployees, getPreviewNames, withLiveValue } from './EmployeePicker.model';
import type { EmployeePickerProps } from './EmployeePicker.types';
import { groupHeaderBoxSx, groupLabelSx, renderPickerGroup } from '../PickerGroup';

const MAX_FILTER_CHARS = 50;

type BtnProps = ComponentProps<typeof IconButton>;

const ClearBtn = forwardRef<HTMLButtonElement, BtnProps>(({ size: _size, ...props }, ref) => (
    <TooltipButton ref={ref} label="Clear" extraSx={{ '& .MuiSvgIcon-root': { fontSize: '1.5rem' } }} {...props} />
));

const OptionsBtn = forwardRef<HTMLButtonElement, BtnProps>((props, ref) => (
    <TooltipButton ref={ref} label="Options" {...props} />
));

const NoClearBtn = () => null;

const AC_SLOTS = {
    clearIndicator: ClearBtn,
    popupIndicator: OptionsBtn,
} as const;

const SINGLE_AC_SLOTS = {
    clearIndicator: NoClearBtn,
    popupIndicator: OptionsBtn,
} as const;

function EmployeeOptionAvatar({ employee }: { employee: Employee }) {
    return (
        <EmployeeAvatar
            employeeId={employee.id}
            src={useProtectedFile(employee.avatar_url)}
            sx={{
                width: 34,
                height: 34,
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                fontWeight: 700,
                fontSize: '0.8rem',
                flexShrink: 0,
            }}
        />
    );
}

function renderEmployeeOption(props: React.HTMLAttributes<HTMLLIElement> & { key?: React.Key }, option: Employee) {
    const { key, ...liProps } = props;
    return (
        <li key={key} {...liProps}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width: '100%', py: 0.25 }}>
                <EmployeeOptionAvatar employee={option} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" noWrap>
                        {option.name}
                    </Typography>
                    <Typography variant="caption" component="p" noWrap sx={{ m: 0, color: 'text.secondary' }}>
                        {option.designation ?? '—'}
                    </Typography>
                </Box>
            </Box>
        </li>
    );
}

function EmployeePickerComponent(pickerProps: EmployeePickerProps) {
    const { options, liveById } = useEmployeePickerViewModel(pickerProps);
    const props = withLiveValue(pickerProps, liveById);
    const { label = 'Employees', required, disabled, error, helperText, displayMode, sx } = props;
    const { filterIds, filterType, filterMode } = props;
    const isPreview = displayMode === 'preview';

    if (isPreview) {
        const names = getPreviewNames(props);

        if (props.pickerMode === 'single') {
            return (
                <Autocomplete
                    disabled
                    freeSolo
                    sx={sx}
                    options={[]}
                    value={names[0] ?? null}
                    renderInput={(params) => <TextField {...params} required={required} label={label} />}
                />
            );
        }

        return (
            <Autocomplete
                multiple
                disabled
                freeSolo
                sx={sx}
                options={[]}
                value={names}
                renderValue={(value, getItemProps) =>
                    value.map((option, index) => {
                        const { key, ...itemProps } = getItemProps({ index });
                        return <Chip key={key} label={option} {...itemProps} />;
                    })
                }
                renderInput={(params) => <TextField {...params} required={required} label={label} />}
            />
        );
    }

    if (props.pickerMode === 'single') {
        const { value, onChange, emptyValueLabel } = props;
        const showEmptyValueLabel = value === null && Boolean(emptyValueLabel);
        return (
            <Autocomplete
                disabled={disabled}
                disableClearable={disabled}
                sx={sx}
                options={options}
                groupBy={(o) => o.department ?? ''}
                getOptionLabel={(o) => o.name}
                filterOptions={filterEmployeeOptions}
                value={value}
                onChange={(_, v) => onChange(v)}
                isOptionEqualToValue={(a, b) => a.id === b.id}
                getOptionDisabled={(o) => isOptionDisabled(o, filterIds, filterType, filterMode)}
                slots={SINGLE_AC_SLOTS}
                renderGroup={renderPickerGroup}
                renderOption={renderEmployeeOption}
                renderInput={(params) => (
                    <TextField
                        {...params}
                        required={required}
                        label={label}
                        placeholder={value === null ? (emptyValueLabel ?? `Select ${label.toLowerCase()}…`) : ''}
                        sx={showEmptyValueLabel ? { '& input::placeholder': { opacity: 1 } } : undefined}
                        error={error}
                        helperText={helperText}
                        slotProps={{
                            ...params.slotProps,
                            ...(showEmptyValueLabel && {
                                inputLabel: { ...params.slotProps.inputLabel, shrink: true },
                            }),
                            htmlInput: { ...params.slotProps.htmlInput, maxLength: MAX_FILTER_CHARS },
                        }}
                    />
                )}
            />
        );
    }

    const { value, onChange, maxSelected } = props;
    const atMax = maxSelected !== undefined && value.length >= maxSelected;

    const renderMultiGroup = (params: AutocompleteRenderGroupParams) => {
        const groupOpts = options.filter((o) => o.department === params.group);
        const selectableOpts = groupOpts.filter((o) => !isOptionDisabled(o, filterIds, filterType, filterMode));
        const selectedCount = selectableOpts.filter((o) => value.some((v) => v.id === o.id)).length;
        const totalCount = selectableOpts.length;
        const allSelected = totalCount > 0 && selectedCount === totalCount;
        const someSelected = selectedCount > 0 && !allSelected;

        const handleToggle = () => onChange(toggleGroupEmployees(value, selectableOpts));

        return (
            <li key={params.key}>
                <Box sx={groupHeaderBoxSx}>
                    <Checkbox
                        size="small"
                        checked={allSelected}
                        indeterminate={someSelected}
                        disabled={disabled}
                        onMouseDown={(e) => e.preventDefault()}
                        onChange={handleToggle}
                        sx={{ p: 0.5 }}
                    />
                    <Typography
                        component="p"
                        sx={{ ...groupLabelSx, cursor: 'pointer' }}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={handleToggle}
                    >
                        {params.group}
                    </Typography>
                </Box>
                <ul style={{ padding: 0, margin: 0 }}>{params.children}</ul>
            </li>
        );
    };

    return (
        <Autocomplete
            multiple
            disableCloseOnSelect
            disabled={disabled}
            sx={sx}
            options={options}
            groupBy={(o) => o.department ?? ''}
            getOptionLabel={(o) => o.name}
            filterOptions={filterEmployeeOptions}
            value={value}
            onChange={(_, v) => onChange(v)}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            slots={AC_SLOTS}
            getOptionDisabled={(o) =>
                isOptionDisabled(o, filterIds, filterType, filterMode) || (atMax && !value.some((v) => v.id === o.id))
            }
            renderGroup={renderMultiGroup}
            renderOption={renderEmployeeOption}
            renderInput={(params) => (
                <TextField
                    {...params}
                    required={required}
                    label={label}
                    placeholder={value.length === 0 ? `Select ${label.toLowerCase()}…` : ''}
                    error={error}
                    helperText={helperText}
                    slotProps={{
                        ...params.slotProps,
                        htmlInput: { ...params.slotProps.htmlInput, maxLength: MAX_FILTER_CHARS },
                    }}
                />
            )}
        />
    );
}

const filterEmployeeOptions = (employees: Employee[], { inputValue }: { inputValue: string }) => {
    const keywords = searchKeywords(inputValue);
    return employees.filter(
        (employee) =>
            !inputValue.trim() || matchesSearch(keywords, employee.name, employee.designation, employee.department),
    );
};

export const EmployeePicker = memo(EmployeePickerComponent);
