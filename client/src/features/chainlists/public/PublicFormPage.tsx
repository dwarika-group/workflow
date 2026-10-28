import type { ReactNode } from 'react';
import { Avatar, Box, Button, Chip, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import CheckIcon from '@mui/icons-material/CheckCircleTwoTone';
import CancelIcon from '@mui/icons-material/CancelTwoTone';
import HourglassIcon from '@mui/icons-material/HourglassFullTwoTone';
import FormIcon from '@mui/icons-material/DescriptionTwoTone';
import { TooltipButton } from 'components';
import { FormEngineRows, usePdfPageThumbnail } from 'components/FormEngine';
import { usePublicFormPageViewModel } from './PublicFormPage.viewmodel';
import { APP_SPACING } from 'config/theme';

function OverlayIcon({ children }: { children: ReactNode }) {
    return (
        <Box
            component="span"
            sx={{
                width: 56,
                height: 56,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid',
                borderColor: (theme: Theme) => alpha(theme.palette.text.primary, 0.23),
                borderRadius: 1,
                bgcolor: 'searchBar.background',
                '&:hover': { borderColor: 'text.primary' },
            }}
        >
            {children}
        </Box>
    );
}

function ThumbBox({ previewUrl, onRemove, label }: { previewUrl?: string; onRemove: () => void; label: string }) {
    return (
        <Box sx={{ position: 'relative', width: 112, height: 112, flexShrink: 0 }}>
            <Box
                sx={{
                    width: '100%',
                    height: '100%',
                    borderRadius: 1,
                    overflow: 'hidden',
                    bgcolor: 'action.hover',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                {previewUrl ? (
                    <Box
                        component="img"
                        src={previewUrl}
                        alt=""
                        sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                ) : (
                    <CircularProgress size={20} />
                )}
            </Box>
            <Box sx={{ position: 'absolute', top: 4, right: 4, transform: 'scale(0.6)', transformOrigin: 'top right' }}>
                <OverlayIcon>
                    <TooltipButton label="Delete" aria-label={label} color="error" onClick={onRemove} sx={{ p: 0.5 }}>
                        <DeleteIcon sx={{ fontSize: '2rem' }} />
                    </TooltipButton>
                </OverlayIcon>
            </Box>
        </Box>
    );
}

function PhotoThumb({ previewUrl, onRemove }: { previewUrl?: string; onRemove: () => void }) {
    return <ThumbBox previewUrl={previewUrl} onRemove={onRemove} label="remove photo" />;
}

function DocumentItem({ previewUrl, onRemove }: { previewUrl?: string; onRemove: () => void }) {
    const thumbnail = usePdfPageThumbnail(previewUrl);
    return <ThumbBox previewUrl={thumbnail} onRemove={onRemove} label="remove document" />;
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

export default function PublicFormPage({ projectId, blueprintId }: { projectId: string; blueprintId: string }) {
    const {
        state,
        form,
        schema,
        serialNumberLabel,
        values,
        errors,
        uploading,
        uploadErrors,
        previewUrls,
        submitting,
        message,
        handleChange,
        handleFilesAdd,
        handleFileRemove,
        handleSubmit,
    } = usePublicFormPageViewModel(projectId, blueprintId);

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
                    <FormIcon fontSize="small" />
                </Avatar>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body1" noWrap>
                        {form?.project_name}
                    </Typography>
                    <Typography variant="caption" component="p" noWrap sx={{ m: 0 }}>
                        {form?.blueprint_name}
                    </Typography>
                </Box>
                {form && (
                    <Chip
                        label={`#${serialNumberLabel}`}
                        size="small"
                        variant="outlined"
                        color="secondary"
                        sx={{ bgcolor: 'searchBar.background', flexShrink: 0 }}
                    />
                )}
            </Box>
            <Stack spacing={APP_SPACING}>
                <FormEngineRows
                    schema={schema}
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
