import { processFileDeletions } from 'job/fileDeletion.job';

export async function drainFileDeletions() {
    while ((await processFileDeletions()) > 0) {
        // Continue until no deletion is ready.
    }
}
