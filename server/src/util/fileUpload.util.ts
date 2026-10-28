type FileUploadValue = 'DISABLED' | 'OPTIONAL' | 'BLOCK_YES' | 'BLOCK_NO' | 'BLOCK_BOTH';

export const isResolutionBlocked = (
    settingFileUpload: FileUploadValue,
    resolution: 'COMPLETED' | 'CANCELLED',
    hasAttachments: boolean,
): boolean => {
    if (hasAttachments) return false;
    if (resolution === 'COMPLETED') {
        return settingFileUpload === 'BLOCK_YES' || settingFileUpload === 'BLOCK_BOTH';
    }
    return settingFileUpload === 'BLOCK_NO' || settingFileUpload === 'BLOCK_BOTH';
};
