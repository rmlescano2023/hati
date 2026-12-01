/**
 * Hands a Blob to the browser as a file download, through a temporary
 * `<a download>` click. The object URL is released after a moment, so the
 * browser has time to start the download first.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
