import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from '../store/native';

/** Closing the share sheet is reported as an error, but is not one. */
const share = (options: Parameters<typeof Share.share>[0]) => Share.share(options).catch(() => undefined);

/** Deletes files from earlier sessions, which the share sheet no longer needs. */
export async function clearOldExports(): Promise<void> {
  const { files } = await Filesystem.readdir({ path: '', directory: Directory.Cache });
  for (const f of files)
    if (/^kharchapaani-.*\.(json|png)$/.test(f.name))
      await Filesystem.deleteFile({ path: f.name, directory: Directory.Cache });
}

export function download(name: string, blob: Blob): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Opens the share sheet with a file. `data` is text, or base64 for a picture. */
export async function shareFile(title: string, name: string, data: string, text = true): Promise<void> {
  // Goes through the private cache, which is cleared of exports on the next launch.
  const { uri } = await Filesystem.writeFile({
    path: name,
    data,
    directory: Directory.Cache,
    ...(text && { encoding: Encoding.UTF8 }),
  });
  await share({ title, files: [uri] });
}

/** Shares text through an app the user picks. Returns false if it was copied instead. */
export async function shareText(text: string): Promise<boolean> {
  if (isNative) {
    await share({ text });
    return true;
  }
  await navigator.clipboard.writeText(text);
  return false;
}
