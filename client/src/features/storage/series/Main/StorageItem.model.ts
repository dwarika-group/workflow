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

const ARCHIVE_MIMES = ['zip', 'x-7z-compressed', 'x-rar-compressed', 'gzip', 'x-tar'];

export function storageMimeIcon(mime: string): typeof FileIcon {
    const type = mime.toLowerCase();
    const subtype = type.split('/')[1] ?? '';
    if (type.startsWith('image/')) return ImageIcon;
    if (type.startsWith('video/')) return VideoIcon;
    if (type.startsWith('audio/')) return AudioIcon;
    if (type === 'application/pdf') return PdfIcon;
    if (ARCHIVE_MIMES.some((archive) => subtype === archive || subtype.endsWith(`+${archive}`))) return ArchiveIcon;
    if (type.includes('spreadsheet') || type.includes('excel') || type === 'text/csv') return SpreadsheetIcon;
    if (type.includes('presentation') || type.includes('powerpoint')) return PresentationIcon;
    if (type.includes('msword') || type.includes('wordprocessing')) return DocumentIcon;
    if (type.startsWith('text/')) return TextIcon;
    return FileIcon;
}
