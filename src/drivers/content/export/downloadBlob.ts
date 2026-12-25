export type DownloadBlobArgs = {
    filename: string;
    blob: Blob;
};

export function downloadBlob(args: DownloadBlobArgs): void {
    const anchor = document.createElement('a');
    const url = URL.createObjectURL(args.blob);
    try {
        anchor.href = url;
        anchor.download = args.filename;
        document.body.appendChild(anchor);
        anchor.click();
    } finally {
        anchor.remove();
        URL.revokeObjectURL(url);
    }
}
