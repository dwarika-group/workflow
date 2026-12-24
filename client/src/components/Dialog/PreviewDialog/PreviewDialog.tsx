import { Box, Typography } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVertTwoTone';
import PrevPageIcon from '@mui/icons-material/ChevronLeftTwoTone';
import NextPageIcon from '@mui/icons-material/ChevronRightTwoTone';
import { OptionMenu, TooltipButton, OverlayIcon } from 'components';
import { ContentDialog } from 'components/Dialog/ContentDialog';
import { ConfirmDialog } from 'components/Dialog/ConfirmDialog';
import { isLocationFile, previewKind } from 'providers/PreviewProvider/previewKinds';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import {
    PAGE_ARROW_SX,
    PAGE_COUNTER_SX,
    fillsPreviewWidth,
    pageCounterText,
    previewFileKey,
} from './PreviewDialog.model';
import { usePreviewDialogViewModel } from './PreviewDialog.viewmodel';
import type { PreviewDialogProps } from './PreviewDialog.types';
import { PreviewError } from './viewers/PreviewError';
import { PreviewImage } from './viewers/PreviewImage';
import { PreviewMap } from './viewers/PreviewMap';
import { PreviewCode } from './viewers/PreviewCode';
import { PreviewNotebook } from './viewers/PreviewNotebook';
import { PreviewMarkdown } from './viewers/PreviewMarkdown';
import { PreviewMedia } from './viewers/PreviewMedia';
import { PreviewPdf } from './viewers/PreviewPdf';
import { PreviewRtf } from './viewers/PreviewRtf';
import { PreviewSheet } from './viewers/PreviewSheet';
import { PreviewSlides } from './viewers/PreviewSlides';
import { PreviewText } from './viewers/PreviewText';
import { PreviewWord } from './viewers/PreviewWord';
import { APP_SPACING } from 'config/theme';

function PreviewBody({
    file,
    page,
    onPages,
}: {
    file: ResolvedPreviewFile;
    page: number;
    onPages: (count: number, labels?: string[]) => void;
}) {
    if (isLocationFile(file)) return <PreviewMap location={file.location!} />;
    if (file.error) return <PreviewError file={file} />;
    switch (previewKind(file)) {
        case 'document':
            return <PreviewPdf file={file} pageNumber={page} />;
        case 'video':
            return <PreviewMedia file={file} kind="video" />;
        case 'audio':
            return <PreviewMedia file={file} kind="audio" />;
        case 'text':
            return <PreviewText file={file} />;
        case 'code':
            return <PreviewCode file={file} />;
        case 'notebook':
            return <PreviewNotebook file={file} />;
        case 'markdown':
            return <PreviewMarkdown file={file} />;
        case 'rtf':
            return <PreviewRtf file={file} />;
        case 'word':
            return <PreviewWord file={file} page={page} onPages={onPages} />;
        case 'sheet':
            return <PreviewSheet file={file} page={page} onPages={onPages} />;
        case 'slides':
            return <PreviewSlides file={file} page={page} onPages={onPages} />;
        default:
            return <PreviewImage file={file} />;
    }
}

export default function PreviewDialog({
    isOpen,
    files,
    canRemove,
    hideOptions,
    removeDisabled,
    confirmTarget,
    onClose,
    onWheel,
    onRequestRemove,
    onCancelRemove,
    onConfirmRemove,
    onDownload,
}: PreviewDialogProps) {
    const {
        pageFor,
        setPageFor,
        pageCountFor,
        pageLabelFor,
        reportPages,
        menuItemsFor,
        openMenu,
        menuAnchor,
        menuItems,
        setMenuAnchor,
        handleMenuClick,
    } = usePreviewDialogViewModel({ isOpen, files, canRemove, removeDisabled, onDownload, onRequestRemove });

    return (
        <>
            <ContentDialog isOpen={isOpen} title="Preview" onCancel={onClose} fullHeight>
                <Box
                    onWheel={onWheel}
                    sx={{
                        display: 'flex',
                        gap: APP_SPACING,
                        flex: 1,
                        minHeight: 0,
                        overflowX: 'auto',
                        overflowY: 'hidden',
                    }}
                >
                    {files.map((file, index) => {
                        const fileKey = previewFileKey(file, index);
                        const page = pageFor(fileKey);
                        const pageCount = pageCountFor(file, fileKey);
                        const hasMenu = !hideOptions && !isLocationFile(file) && menuItemsFor(file).length > 0;
                        return (
                            <Box
                                key={fileKey}
                                sx={{
                                    position: 'relative',
                                    height: '100%',
                                    flexShrink: 0,
                                    width: fillsPreviewWidth(file) ? '100%' : undefined,
                                    bgcolor: 'background.paper',
                                }}
                            >
                                <PreviewBody file={file} page={page} onPages={reportPages(fileKey)} />
                                {pageCount > 1 && (
                                    <>
                                        <Box sx={{ ...PAGE_ARROW_SX, left: 8 }}>
                                            <OverlayIcon>
                                                <TooltipButton
                                                    label="Previous"
                                                    aria-label="previous"
                                                    disabled={page <= 1}
                                                    onClick={() => setPageFor(fileKey, page - 1)}
                                                >
                                                    <PrevPageIcon />
                                                </TooltipButton>
                                            </OverlayIcon>
                                        </Box>
                                        <Box sx={{ ...PAGE_ARROW_SX, right: 8 }}>
                                            <OverlayIcon>
                                                <TooltipButton
                                                    label="Next"
                                                    aria-label="next"
                                                    disabled={page >= pageCount}
                                                    onClick={() => setPageFor(fileKey, page + 1)}
                                                >
                                                    <NextPageIcon />
                                                </TooltipButton>
                                            </OverlayIcon>
                                        </Box>
                                        <Box sx={PAGE_COUNTER_SX}>
                                            <OverlayIcon>
                                                <Typography
                                                    variant="caption"
                                                    noWrap
                                                    sx={{ display: 'block', px: 1.5, py: 0.5 }}
                                                >
                                                    {pageCounterText(page, pageCount, pageLabelFor(fileKey))}
                                                </Typography>
                                            </OverlayIcon>
                                        </Box>
                                    </>
                                )}
                                {hasMenu && (
                                    <Box sx={{ position: 'absolute', top: 8, right: 8, zIndex: 10 }}>
                                        <OverlayIcon>
                                            <TooltipButton
                                                label="Options"
                                                aria-label="file options"
                                                onClick={(e) => openMenu(fileKey, e.currentTarget)}
                                            >
                                                <MoreVertIcon />
                                            </TooltipButton>
                                        </OverlayIcon>
                                    </Box>
                                )}
                            </Box>
                        );
                    })}
                </Box>
            </ContentDialog>
            <OptionMenu anchor={menuAnchor} setAnchor={setMenuAnchor} items={menuItems} onClick={handleMenuClick} />
            <ConfirmDialog
                isOpen={confirmTarget !== null}
                description="Do you really want to remove this file?"
                onCancel={onCancelRemove}
                onConfirm={onConfirmRemove}
            />
        </>
    );
}
