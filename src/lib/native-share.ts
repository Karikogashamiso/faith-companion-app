/**
 * The system share sheet in the iOS and Android apps. Callers check
 * `isNativePlatform()` first; the web keeps its own copy and share paths.
 */

/** Closing the sheet without picking a target rejects the call; that is not an error. */
function isCancel(err: unknown): boolean {
  return /cancel/i.test(err instanceof Error ? err.message : String(err));
}

export async function shareText(input: { title: string; text: string }): Promise<void> {
  const { Share } = await import("@capacitor/share");
  try {
    await Share.share({ title: input.title, text: input.text, dialogTitle: input.title });
  } catch (err) {
    if (!isCancel(err)) throw err;
  }
}

/** Shares a PNG given as a data URL: written to the app's cache, then handed to the sheet. */
export async function shareImage(input: {
  dataUrl: string;
  fileName: string;
  title: string;
}): Promise<void> {
  const [{ Share }, { Filesystem, Directory }] = await Promise.all([
    import("@capacitor/share"),
    import("@capacitor/filesystem"),
  ]);
  const { uri } = await Filesystem.writeFile({
    path: input.fileName,
    data: input.dataUrl.replace(/^data:[^,]*,/, ""),
    directory: Directory.Cache,
  });
  try {
    await Share.share({ title: input.title, files: [uri], dialogTitle: input.title });
  } catch (err) {
    if (!isCancel(err)) throw err;
  }
}
