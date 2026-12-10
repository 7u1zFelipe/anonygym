import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import {
  calculateDownloadProgress,
  getApkFileName,
  isSafeReleaseUrl,
} from './appUpdate';

export interface ApkDownloadProgress {
  written: number;
  expected: number;
  ratio: number | null;
  percent: number | null;
}

export interface ActiveApkDownload {
  promise: Promise<{ status: 'completed'; uri: string } | { status: 'cancelled' }>;
  cancel: () => Promise<void>;
}

let installerLaunchInFlight = false;

export function supportsInAppApkInstall(): boolean {
  return Platform.OS === 'android' && Boolean(FileSystem.cacheDirectory);
}

export function getApkCacheUri(version: string): string {
  const baseDir = FileSystem.cacheDirectory ?? '';
  return `${baseDir}${getApkFileName(version)}`;
}

export async function findCachedApk(version: string): Promise<string | null> {
  if (!supportsInAppApkInstall()) return null;
  const targetUri = getApkCacheUri(version);
  try {
    const info = await FileSystem.getInfoAsync(targetUri);
    if (info.exists && typeof info.size === 'number' && info.size > 1024 * 100) {
      return targetUri;
    }
  } catch {
    // ignore cache check error
  }
  return null;
}

export async function cleanupOldCachedApks(keepFileName?: string): Promise<void> {
  const dir = FileSystem.cacheDirectory;
  if (!dir) return;
  try {
    const files = await FileSystem.readDirectoryAsync(dir);
    const oldApks = files.filter(
      (name) =>
        name.startsWith('anonygym-') &&
        name.endsWith('.apk') &&
        name !== keepFileName
    );
    await Promise.all(
      oldApks.map((name) =>
        FileSystem.deleteAsync(`${dir}${name}`, { idempotent: true }).catch(() => {})
      )
    );
  } catch {
    // ignore directory cleanup errors
  }
}

export function startApkDownload(
  downloadUrl: string,
  version: string,
  onProgress: (progress: ApkDownloadProgress) => void
): ActiveApkDownload {
  if (!supportsInAppApkInstall()) {
    return {
      promise: Promise.reject(
        new Error('Instalação direta pelo app disponível apenas no Android.')
      ),
      cancel: async () => {},
    };
  }

  if (!isSafeReleaseUrl(downloadUrl)) {
    return {
      promise: Promise.reject(new Error('Link de download inválido ou inseguro.')),
      cancel: async () => {},
    };
  }

  const fileName = getApkFileName(version);
  const fileUri = getApkCacheUri(version);
  let cancelled = false;
  let resumable: FileSystem.DownloadResumable | null = null;

  const cancel = async () => {
    cancelled = true;
    try {
      await resumable?.cancelAsync();
    } catch {
      // ignore cancel errors
    }
    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
  };

  const promise = (async (): Promise<
    { status: 'completed'; uri: string } | { status: 'cancelled' }
  > => {
    await cleanupOldCachedApks(fileName);
    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});

    if (cancelled) {
      return { status: 'cancelled' };
    }

    resumable = FileSystem.createDownloadResumable(
      downloadUrl,
      fileUri,
      {},
      (data) => {
        if (cancelled) return;
        const { ratio, percent } = calculateDownloadProgress(
          data.totalBytesWritten,
          data.totalBytesExpectedToWrite
        );
        onProgress({
          written: data.totalBytesWritten,
          expected: data.totalBytesExpectedToWrite,
          ratio,
          percent,
        });
      }
    );

    const result = await resumable.downloadAsync();

    if (cancelled || !result) {
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
      return { status: 'cancelled' };
    }

    // SDK 58 FileSystemLegacyModule resolves HTTP 4xx/5xx without rejecting — check status explicitly
    if (result.status < 200 || result.status >= 300) {
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
      throw new Error(`Falha ao baixar arquivo (HTTP ${result.status}).`);
    }

    const info = await FileSystem.getInfoAsync(result.uri);
    if (!info.exists || typeof info.size !== 'number' || info.size < 1024 * 100) {
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
      throw new Error('O arquivo baixado parece incompleto. Tente novamente.');
    }

    return { status: 'completed', uri: result.uri };
  })();

  return { promise, cancel };
}

export async function launchAndroidApkInstaller(
  localUri: string
): Promise<'launched' | 'missing-file' | 'busy' | 'error'> {
  if (Platform.OS !== 'android') return 'error';
  if (installerLaunchInFlight) return 'busy';

  installerLaunchInFlight = true;
  try {
    const info = await FileSystem.getInfoAsync(localUri);
    if (!info.exists) {
      return 'missing-file';
    }

    const contentUri = await FileSystem.getContentUriAsync(localUri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: 'application/vnd.android.package-archive',
      flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
    });
    return 'launched';
  } catch (error) {
    console.warn('[apkInstaller] Failed to launch installer:', error);
    return 'error';
  } finally {
    installerLaunchInFlight = false;
  }
}
