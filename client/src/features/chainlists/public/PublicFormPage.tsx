import type { ReactNode } from 'react';
import {
    Avatar,
    Box,
    Button,
    Chip,
    CircularProgress,
    InputAdornment,
    Paper,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/CheckCircleTwoTone';
import CancelIcon from '@mui/icons-material/CancelTwoTone';
import HourglassIcon from '@mui/icons-material/HourglassFullTwoTone';
import FormIcon from '@mui/icons-material/DescriptionTwoTone';
import LockIcon from '@mui/icons-material/LockTwoTone';
import VisibilityIcon from '@mui/icons-material/VisibilityTwoTone';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOffTwoTone';
import { TooltipButton } from 'components';
import { FileThumb, FormEngineRows, usePdfPageThumbnail } from 'components/FormEngine';
import { FORM_PASSWORD_MAX_CHARS } from 'features/chainlists/shared/utility/formPassword';
import { usePublicFormPageViewModel } from './PublicFormPage.viewmodel';
import { APP_SPACING } from 'config/theme';

function PhotoThumb({ previewUrl, onRemove }: { previewUrl?: string; onRemove: () => void }) {
    return <FileThumb previewUrl={previewUrl} onRemove={onRemove} label="remove photo" />;
}

function DocumentItem({ previewUrl, onRemove }: { previewUrl?: string; onRemove: () => void }) {
    const thumbnail = usePdfPageThumbnail(previewUrl);
    return <FileThumb previewUrl={thumbnail} onRemove={onRemove} label="remove document" />;
}

function PageShell({ children }: { children: ReactNode }) {
    return (
        <Box
            sx={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'center',
                p: { xs: 1.5, sm: 4 },
                bgcolor: 'background.default',
            }}
        >
            <Paper elevation={1} sx={{ width: '100%', maxWidth: 560, p: APP_SPACING }}>
                {children}
            </Paper>
        </Box>
    );
}

function PageHeader({
    icon,
    title,
    subtitle,
    trailing,
}: {
    icon: ReactNode;
    title?: string;
    subtitle?: string;
    trailing?: ReactNode;
}) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3 }}>
            <Avatar
                sx={{
                    width: 36,
                    height: 36,
                    bgcolor: 'primary.main',
                    color: 'primary.contrastText',
                    flexShrink: 0,
                }}
            >
                {icon}
            </Avatar>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body1" noWrap>
                    {title}
                </Typography>
                <Typography variant="caption" component="p" noWrap sx={{ m: 0 }}>
                    {subtitle}
                </Typography>
            </Box>
            {trailing}
        </Box>
    );
}

export default function PublicFormPage({ projectId, blueprintId }: { projectId: string; blueprintId: string }) {
    const {
        state,
        form,
        fields,
        serialNumberLabel,
        values,
        errors,
        uploading,
        uploadErrors,
        previewUrls,
        submitting,
        message,
        promptNames,
        passwordInput,
        passwordError,
        showPassword,
        setShowPassword,
        unlocking,
        handlePasswordInput,
        handleUnlock,
        handleChange,
        handleFilesAdd,
        handleFileRemove,
        handleSubmit,
    } = usePublicFormPageViewModel(projectId, blueprintId);

    if (state === 'password') {
        return (
            <PageShell>
                <PageHeader
                    icon={<LockIcon fontSize="small" />}
                    title={promptNames?.project_name ?? 'Password required'}
                    subtitle={promptNames?.blueprint_name ?? 'Enter the password to open this form'}
                />
                <Stack spacing={APP_SPACING}>
                    <TextField
                        fullWidth
                        required
                        autoFocus
                        label="Password"
                        placeholder="Enter form password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={passwordInput}
                        onChange={(e) => handlePasswordInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleUnlock();
                        }}
                        error={!!passwordError}
                        helperText={passwordError}
                        slotProps={{
                            htmlInput: { maxLength: FORM_PASSWORD_MAX_CHARS },
                            input: {
                                endAdornment: (
                                    <InputAdornment position="end" sx={{ mr: -0.6 }}>
                                        <TooltipButton
                                            label={showPassword ? 'Hide' : 'Show'}
                                            onClick={() => setShowPassword((v) => !v)}
                                        >
                                            {showPassword ? (
                                                <VisibilityOffIcon fontSize="inherit" />
                                            ) : (
                                                <VisibilityIcon fontSize="inherit" />
                                            )}
                                        </TooltipButton>
                                    </InputAdornment>
                                ),
                            },
                        }}
                    />
                    <Button
                        variant="outlined"
                        fullWidth
                        sx={{ height: 56 }}
                        onClick={handleUnlock}
                        color="primary"
                        disabled={unlocking}
                    >
                        {unlocking ? <CircularProgress size={20} /> : 'Unlock'}
                    </Button>
                </Stack>
            </PageShell>
        );
    }

    if (state === 'message' && message) {
        return (
            <PageShell>
                <Box
                    sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', py: 2 }}
                >
                    {message.variant === 'loading' ? (
                        <HourglassIcon color="warning" sx={{ fontSize: 48, mb: 2.5 }} />
                    ) : message.variant === 'success' ? (
                        <CheckIcon color="success" sx={{ fontSize: 48, mb: 2.5 }} />
                    ) : (
                        <CancelIcon color="error" sx={{ fontSize: 48, mb: 2.5 }} />
                    )}
                    <Typography variant="body1" sx={{ mb: message.subtitle ? 0.5 : 0 }}>
                        {message.title}
                    </Typography>
                    {message.subtitle && (
                        <Typography variant="caption" component="p" sx={{ m: 0 }}>
                            {message.subtitle}
                        </Typography>
                    )}
                </Box>
            </PageShell>
        );
    }

    return (
        <PageShell>
            <PageHeader
                icon={<FormIcon fontSize="small" />}
                title={form?.project_name}
                subtitle={form?.blueprint_name}
                trailing={
                    form && (
                        <Chip
                            label={`#${serialNumberLabel}`}
                            size="small"
                            variant="outlined"
                            color="secondary"
                            sx={{ bgcolor: 'searchBar.background', flexShrink: 0 }}
                        />
                    )
                }
            />
            <Stack spacing={APP_SPACING}>
                <FormEngineRows
                    form={fields}
                    getFormFieldProps={(index) => ({
                        value: values[index] ?? '',
                        error: errors[index] || uploadErrors[index] || '',
                        onChange: (value: string) => handleChange(index, value),
                        uploading: uploading[index] ?? false,
                        onFilesAdd: (files: File[]) => handleFilesAdd(index, files),
                        onFileRemove: (url: string) => handleFileRemove(index, url),
                        renderPhotoThumb: (url, onRemove) => (
                            <PhotoThumb key={url} previewUrl={previewUrls[url]} onRemove={onRemove} />
                        ),
                        renderDocumentThumb: (url, _docIndex, onRemove) => (
                            <DocumentItem key={url} previewUrl={previewUrls[url]} onRemove={onRemove} />
                        ),
                    })}
                />
                <Button
                    variant="outlined"
                    fullWidth
                    sx={{ height: 56 }}
                    onClick={handleSubmit}
                    color="primary"
                    disabled={submitting}
                >
                    {submitting ? <CircularProgress size={20} /> : 'Submit'}
                </Button>
            </Stack>
        </PageShell>
    );
}
