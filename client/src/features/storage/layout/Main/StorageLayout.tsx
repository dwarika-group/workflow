import { Box } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { DialogInstances } from 'components';
import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { PageLayout, PagePlaceholder } from 'layouts/PageLayout';
import { BOTTOM_NAV_OFFSET } from 'providers/LayoutProvider/LayoutProvider.model';
import EmptyVector from 'features/storage/vector/EmptyVector';
import DropVector from 'features/storage/vector/DropVector';
import { RenameDialog } from 'features/storage/dialog/Rename';
import { ShareDialog } from 'features/storage/dialog/Share';
import { StorageItemRecord } from 'features/storage/record/Main';
import { TABS } from './StorageLayout.model';
import { useStorageLayoutViewModel } from './StorageLayout.viewmodel';

export default function StorageLayout() {
    const {
        canWrite,
        writeLocked,
        tab,
        setTab,
        tabFiles,
        tabHasNext,
        fileInputRef,
        openFilePicker,
        handlePick,
        isDropping,
        dropHandlers,
        renameDialog,
        shareDialog,
        renameNameOf,
        shareFileOf,
        pendingAddIds,
        handleRename,
        handleRenameSave,
        handleShare,
        handleMarker,
        handleShareSave,
        handleRemove,
        handleDownload,
        handlePreview,
        handleReachedEnd,
    } = useStorageLayoutViewModel();

    const isOwned = tab === 'OWNED';

    return (
        <Box sx={{ display: 'contents' }} {...dropHandlers}>
            <PageLayout
                disableScroll
                placeholder={{
                    show: tabFiles.length === 0,
                    vector: <EmptyVector />,
                    title: 'Nothing here yet',
                    readModeDescription: isOwned ? 'Files will appear here' : 'Received files will appear here',
                    writeModeDescription: isOwned ? 'Tap + or drop files to upload' : 'Received files will appear here',
                    canWrite,
                }}
                fab={{
                    show: canWrite && isOwned,
                    disabled: writeLocked,
                    tooltip: 'Upload files',
                    onClick: openFilePicker,
                }}
                nav={{ tabs: TABS, value: tab, onChange: setTab }}
                overlay={
                    <>
                        <input ref={fileInputRef} type="file" multiple hidden onChange={handlePick} />
                        {isDropping && (
                            <Box
                                sx={(theme) => ({
                                    position: 'absolute',
                                    inset: 0,
                                    bottom: `calc(${BOTTOM_NAV_OFFSET})`,
                                    zIndex: theme.zIndex.speedDial + 1,
                                    pointerEvents: 'none',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    border: `2px dashed ${theme.palette.primary.main}`,
                                    bgcolor: 'background.default',
                                    backgroundImage: `linear-gradient(${alpha(theme.palette.primary.main, 0.08)}, ${alpha(theme.palette.primary.main, 0.08)})`,
                                })}
                            >
                                <PagePlaceholder
                                    vector={<DropVector />}
                                    title="Drop files to upload"
                                    description="Release to upload them to Owned"
                                />
                            </Box>
                        )}
                        <DialogInstances of={renameDialog} live={renameNameOf}>
                            {(instance, { isOpen, close, live }) => (
                                <DialogItemScope present={tabFiles.some(({ id }) => id === instance.fileId)}>
                                    <RenameDialog
                                        isOpen={isOpen}
                                        initialName={live}
                                        forceEnable={instance.restored}
                                        serverFieldErrors={instance.serverErrors}
                                        onSave={(name) => handleRenameSave(instance, name, close)}
                                        onCancel={close}
                                    />
                                </DialogItemScope>
                            )}
                        </DialogInstances>
                        <DialogInstances of={shareDialog} live={shareFileOf}>
                            {(instance, { isOpen, close, live }) => (
                                <DialogItemScope present={tabFiles.some(({ id }) => id === instance.fileId)}>
                                    <ShareDialog
                                        isOpen={isOpen}
                                        file={live}
                                        initialData={instance.draft}
                                        forceEnable={instance.draft !== null}
                                        serverFieldErrors={instance.serverErrors}
                                        onSave={(payload) => handleShareSave(instance, payload, close)}
                                        onCancel={close}
                                    />
                                </DialogItemScope>
                            )}
                        </DialogInstances>
                    </>
                }
            >
                <StorageItemRecord
                    key={tab}
                    tab={tab}
                    items={tabFiles}
                    canWrite={canWrite}
                    onPreview={handlePreview}
                    onRename={handleRename}
                    onDownload={handleDownload}
                    onShare={handleShare}
                    onMarker={handleMarker}
                    onRemove={handleRemove}
                    hasNextPage={tabHasNext}
                    onReachedEnd={handleReachedEnd}
                    pendingAddIds={pendingAddIds}
                />
            </PageLayout>
        </Box>
    );
}
