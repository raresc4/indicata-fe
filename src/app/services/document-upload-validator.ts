export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const PDF_MIME_TYPE = 'application/pdf';
const PDF_EXTENSION = /\.pdf$/i;

export function validatePdfUpload(file: File): string | null {
  if (file.type !== PDF_MIME_TYPE && !PDF_EXTENSION.test(file.name)) {
    return 'Only PDF files can be uploaded.';
  }
  if (file.size === 0) {
    return 'This file is empty.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'This file is larger than 50 MB.';
  }
  return null;
}
