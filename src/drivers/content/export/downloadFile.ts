import { downloadBlob } from './downloadBlob';

export type DownloadTextArgs = {
    filename: string;
    content: string;
    mime?: string;
};

export function downloadText(args: DownloadTextArgs): void {
    const mime = args.mime || 'text/plain;charset=utf-8';
    const blob = new Blob([args.content], { type: mime });
    downloadBlob({ filename: args.filename, blob });
}

