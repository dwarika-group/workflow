import { DialogInstances } from 'components';
import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { PageLayout } from 'layouts/PageLayout';
import EmptyVector from 'features/storage/vector/EmptyVector';
import { UploadDialog } from 'features/storage/dialog/Upload';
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
        storageLeft,
        uploadDialog,
        renameDialog,
        shareDialog,
        renameNameOf,
        shareFileOf,
        pendingAddIds,
        handleUpload,
        handleRename,
        handleRenameSave,
        handleShare,
        handleShareSave,
        handleRemove,
        handleDownload,
        handleReachedEnd,
    } = useStorageLayoutViewModel();

    const isHome = tab === 'HOME';

    return (
        <PageLayout
            disableScroll
            placeholder={{
                show: tabFiles.length === 0,
                vector: <EmptyVector />,
                title: 'Nothing here yet',
                readModeDescription: isHome ? 'Files will appear here' : 'Shared files will appear here',
                writeModeDescription: isHome ? 'Tap + to upload a file' : 'Shared files will appear here',
                canWrite,
            }}
            fab={{
                show: canWrite && isHome,
                disabled: writeLocked,
                tooltip: 'Upload files',
                onClick: () => uploadDialog.open({}),
            }}
            nav={{ tabs: TABS, value: tab, onChange: setTab }}
            overlay={
                <>
                    <DialogInstances of={uploadDialog}>
                        {(_instance, { isOpen, close }) => (
                            <UploadDialog
                                isOpen={isOpen}
                                left={storageLeft}
                                onUpload={(files) => handleUpload(files, close)}
                                onCancel={close}
                            />
                        )}
                    </DialogInstances>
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
                onRename={handleRename}
                onDownload={handleDownload}
                onShare={handleShare}
                onRemove={handleRemove}
                hasNextPage={tabHasNext}
                onReachedEnd={handleReachedEnd}
                pendingAddIds={pendingAddIds}
            />
        </PageLayout>
    );
}
