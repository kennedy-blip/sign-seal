export async function shareOrDownload({ bytes, filename, mimeType, title }) {
  const file = new File([bytes], filename, { type: mimeType });
  const { Capacitor } = await import('@capacitor/core');

  if (Capacitor.isNativePlatform()) {
    const { Share } = await import('@capacitor/share');
    return Share.share({
      title,
      dialogTitle: title,
      text: 'Shared from SIGN-SEAL. Review the included trust limitations.',
      files: [file]
    });
  }

  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { activityType: 'browser-download' };
}
