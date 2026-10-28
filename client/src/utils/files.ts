export const readFileIntoMemory = async (file: File): Promise<File> =>
    new File([await file.arrayBuffer()], file.name, { type: file.type, lastModified: file.lastModified });
