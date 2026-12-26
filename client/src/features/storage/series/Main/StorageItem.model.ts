import ImageIcon from '@mui/icons-material/ImageTwoTone';
import VideoIcon from '@mui/icons-material/VideoFileTwoTone';
import AudioIcon from '@mui/icons-material/AudioFileTwoTone';
import PdfIcon from '@mui/icons-material/PictureAsPdfTwoTone';
import ArchiveIcon from '@mui/icons-material/FolderZipTwoTone';
import SpreadsheetIcon from '@mui/icons-material/TableChartTwoTone';
import PresentationIcon from '@mui/icons-material/SlideshowTwoTone';
import DocumentIcon from '@mui/icons-material/ArticleTwoTone';
import TextIcon from '@mui/icons-material/DescriptionTwoTone';
import CodeIcon from '@mui/icons-material/CodeTwoTone';
import BookIcon from '@mui/icons-material/MenuBookTwoTone';
import AndroidIcon from '@mui/icons-material/AndroidTwoTone';
import AppIcon from '@mui/icons-material/AppsTwoTone';
import DiscIcon from '@mui/icons-material/AlbumTwoTone';
import FontIcon from '@mui/icons-material/FontDownloadTwoTone';
import CalendarIcon from '@mui/icons-material/EventTwoTone';
import ContactIcon from '@mui/icons-material/ContactPageTwoTone';
import EmailIcon from '@mui/icons-material/EmailTwoTone';
import ModelIcon from '@mui/icons-material/ViewInArTwoTone';
import DatabaseIcon from '@mui/icons-material/StorageTwoTone';
import KeyIcon from '@mui/icons-material/KeyTwoTone';
import FileIcon from '@mui/icons-material/InsertDriveFileTwoTone';
import { STORAGE_MIME_KINDS } from './StorageItem.mimes';
import type { StorageFileKind } from './StorageItem.types';

const KIND_ICONS: Record<StorageFileKind, typeof FileIcon> = {
    image: ImageIcon,
    video: VideoIcon,
    audio: AudioIcon,
    pdf: PdfIcon,
    archive: ArchiveIcon,
    spreadsheet: SpreadsheetIcon,
    presentation: PresentationIcon,
    document: DocumentIcon,
    text: TextIcon,
    code: CodeIcon,
    book: BookIcon,
    android: AndroidIcon,
    app: AppIcon,
    disc: DiscIcon,
    font: FontIcon,
    calendar: CalendarIcon,
    contact: ContactIcon,
    email: EmailIcon,
    model: ModelIcon,
    database: DatabaseIcon,
    key: KeyIcon,
    file: FileIcon,
};

const GROUP_KINDS: Partial<Record<string, StorageFileKind>> = {
    image: 'image',
    video: 'video',
    audio: 'audio',
    font: 'font',
    model: 'model',
    message: 'email',
    multipart: 'email',
};

const CODE_SUFFIXES = ['+xml', '+json', '+json-seq', '+yaml', '+cbor', '+jwt'];

const CODE_EXTENSIONS = new Set([
    'bat',
    'c',
    'cc',
    'cjs',
    'cmd',
    'cpp',
    'cs',
    'css',
    'dart',
    'env',
    'go',
    'gradle',
    'h',
    'hpp',
    'htm',
    'html',
    'ini',
    'java',
    'js',
    'json',
    'jsx',
    'kt',
    'kts',
    'less',
    'lua',
    'm',
    'mjs',
    'php',
    'pl',
    'ps1',
    'py',
    'r',
    'rb',
    'rs',
    'sass',
    'scala',
    'scss',
    'sh',
    'sql',
    'swift',
    'toml',
    'ts',
    'tsx',
    'vue',
    'xml',
    'yaml',
    'yml',
    'zsh',
]);

const EXTENSION_KINDS: Partial<Record<string, StorageFileKind>> = {
    '3mf': 'model',
    '7z': 'archive',
    aab: 'android',
    apk: 'android',
    appimage: 'app',
    azw3: 'book',
    bz2: 'archive',
    cer: 'key',
    crt: 'key',
    db: 'database',
    deb: 'app',
    dmg: 'disc',
    eml: 'email',
    epub: 'book',
    exe: 'app',
    fbx: 'model',
    glb: 'model',
    gltf: 'model',
    gz: 'archive',
    ics: 'calendar',
    img: 'disc',
    iso: 'disc',
    key: 'key',
    lz: 'archive',
    lzma: 'archive',
    mobi: 'book',
    msg: 'email',
    msi: 'app',
    numbers: 'spreadsheet',
    obj: 'model',
    odp: 'presentation',
    ods: 'spreadsheet',
    odt: 'document',
    otf: 'font',
    p12: 'key',
    pages: 'document',
    pem: 'key',
    pfx: 'key',
    pkg: 'app',
    pub: 'key',
    rar: 'archive',
    rpm: 'app',
    rtf: 'document',
    sqlite: 'database',
    sqlite3: 'database',
    stl: 'model',
    tar: 'archive',
    tgz: 'archive',
    tsv: 'spreadsheet',
    ttf: 'font',
    vcf: 'contact',
    woff: 'font',
    woff2: 'font',
    xz: 'archive',
    zip: 'archive',
    zst: 'archive',
};

const extensionOf = (name: string): string => {
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
};

export function storageFileKind(mime: string, name = ''): StorageFileKind {
    const type = mime.toLowerCase();
    const [group = '', subtype = ''] = type.split('/');
    const extension = extensionOf(name);
    if (CODE_EXTENSIONS.has(extension)) return 'code';
    const known = STORAGE_MIME_KINDS[type];
    if (known) return known;
    const byGroup = GROUP_KINDS[group];
    if (byGroup) return byGroup;
    if (subtype.endsWith('+zip')) return 'archive';
    if (CODE_SUFFIXES.some((suffix) => subtype.endsWith(suffix))) return 'code';
    if (type.includes('spreadsheet') || type.includes('excel')) return 'spreadsheet';
    if (type.includes('presentation') || type.includes('powerpoint')) return 'presentation';
    if (type.includes('msword') || type.includes('wordprocessing')) return 'document';
    const byExtension = EXTENSION_KINDS[extension];
    if (byExtension) return byExtension;
    if (group === 'text') return 'text';
    return 'file';
}

export const storageMimeIcon = (mime: string, name = ''): typeof FileIcon => KIND_ICONS[storageFileKind(mime, name)];
