import { describe, expect, it } from 'vitest';
import ImageIcon from '@mui/icons-material/ImageTwoTone';
import VideoIcon from '@mui/icons-material/VideoFileTwoTone';
import AudioIcon from '@mui/icons-material/AudioFileTwoTone';
import PdfIcon from '@mui/icons-material/PictureAsPdfTwoTone';
import ArchiveIcon from '@mui/icons-material/FolderZipTwoTone';
import SpreadsheetIcon from '@mui/icons-material/TableChartTwoTone';
import PresentationIcon from '@mui/icons-material/SlideshowTwoTone';
import DocumentIcon from '@mui/icons-material/ArticleTwoTone';
import TextIcon from '@mui/icons-material/DescriptionTwoTone';
import FileIcon from '@mui/icons-material/InsertDriveFileTwoTone';
import CodeIcon from '@mui/icons-material/CodeTwoTone';
import BookIcon from '@mui/icons-material/MenuBookTwoTone';
import AndroidIcon from '@mui/icons-material/AndroidTwoTone';
import FontIcon from '@mui/icons-material/FontDownloadTwoTone';
import DiscIcon from '@mui/icons-material/AlbumTwoTone';
import KeyIcon from '@mui/icons-material/KeyTwoTone';
import { storageStatusLabel } from 'features/storage/layout/Main/StorageLayout.model';
import { storageMimeIcon } from 'features/storage/series/Main/StorageItem.model';
import type { ReceivedStorageFileData, StorageFileData } from 'features/storage/series/Main/StorageItem.types';
import { storageFileUrl } from 'utils/attachmentUrl';

const owned: StorageFileData = {
    id: 'file',
    employee_id: 'owner',
    name: 'Notes.txt',
    size: 10,
    mime: 'text/plain',
    public: false,
    recipient_ids: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
};

const received: ReceivedStorageFileData = {
    id: 'received',
    employee_id: 'owner',
    name: 'Notes.txt',
    size: 10,
    mime: 'text/plain',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    suspended: false,
};

describe('storage model', () => {
    it('labels each file by who can open it', () => {
        expect(storageStatusLabel(owned)).toBe('Private');
        expect(storageStatusLabel({ ...owned, public: true })).toBe('Public');
        expect(storageStatusLabel({ ...owned, public: true, recipient_ids: ['recipient'] })).toBe('Public');
        expect(storageStatusLabel({ ...owned, recipient_ids: ['recipient'] })).toBe('Shared');
        expect(storageStatusLabel(received)).toBe('Received');
        expect(storageStatusLabel({ ...received, suspended: true })).toBe('Unavailable');
    });

    it.each([
        ['image/png', ImageIcon],
        ['video/mp4', VideoIcon],
        ['audio/mpeg', AudioIcon],
        ['application/pdf', PdfIcon],
        ['application/zip', ArchiveIcon],
        ['application/x-7z-compressed', ArchiveIcon],
        ['application/x-rar-compressed', ArchiveIcon],
        ['application/gzip', ArchiveIcon],
        ['application/x-tar', ArchiveIcon],
        ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', SpreadsheetIcon],
        ['application/vnd.ms-excel', SpreadsheetIcon],
        ['text/csv', SpreadsheetIcon],
        ['application/vnd.openxmlformats-officedocument.presentationml.presentation', PresentationIcon],
        ['application/vnd.ms-powerpoint', PresentationIcon],
        ['application/msword', DocumentIcon],
        ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', DocumentIcon],
        ['text/plain', TextIcon],
        ['application/octet-stream', FileIcon],
        ['', FileIcon],
    ])('shows the right icon for %s', (mime, icon) => {
        expect(storageMimeIcon(mime)).toBe(icon);
    });

    it.each([
        ['application/json', 'data.json', CodeIcon],
        ['text/x-python', 'script.py', CodeIcon],
        ['application/octet-stream', 'Main.kt', CodeIcon],
        ['video/mp2t', 'index.ts', CodeIcon],
        ['text/html', 'page.html', CodeIcon],
        ['', 'deploy.sh', CodeIcon],
        ['application/manifest+json', 'site.webmanifest', CodeIcon],
        ['application/epub+zip', 'book.epub', BookIcon],
        ['application/vnd.android.package-archive', 'app.apk', AndroidIcon],
        ['font/ttf', 'Font.ttf', FontIcon],
        ['application/octet-stream', 'disk.iso', DiscIcon],
        ['application/x-zip-compressed', 'photos.zip', ArchiveIcon],
        ['application/octet-stream', 'backup.tar.gz', ArchiveIcon],
        ['application/x-x509-ca-cert', 'server.crt', KeyIcon],
        ['application/vnd.oasis.opendocument.text', 'letter.odt', DocumentIcon],
        ['text/plain', 'notes.txt', TextIcon],
        ['application/octet-stream', 'blob.bin', FileIcon],
    ])('shows the right icon for %s named %s', (mime, name, icon) => {
        expect(storageMimeIcon(mime, name)).toBe(icon);
    });

    it('builds the download path for a file', () => {
        expect(storageFileUrl('abc')).toBe('/api/v1/storage/abc/show?download=1');
    });
});
