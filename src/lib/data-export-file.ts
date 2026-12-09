import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export type FileAction = { kind: 'DOWNLOADED' | 'SHARE_SHEET_OPENED'; message: string };
/** O que basta para entregar o arquivo de exportação JSON. */
export type ExportFile = { json: string; fileName: string; operationId: number };
export type ExportTemporaryFile = { uri: string; delete: () => void };
export type ExportFileDependencies = {
  platform: string;
  downloadWeb: (result: ExportFile) => void;
  isSharingAvailable: () => Promise<boolean>;
  createTemporaryFile: (result: ExportFile) => ExportTemporaryFile;
  share: (uri: string) => Promise<void>;
  retainAfterShare: (file: ExportTemporaryFile) => void;
};

const RETENTION_MS = 24 * 60 * 60 * 1000;
const TEMPORARY_PREFIX = 'tcdf-study-export-op-';
const protectedTemporaryUris = new Set<string>();

/**
 * Revalidates account/operation after every wait and immediately before delivery.
 * Shared files are retained for 24h because shareAsync cannot confirm when another app finished reading.
 */
export async function saveOrShareExport(
  result: ExportFile,
  assertCurrent: () => void,
  dependencies = nativeDependencies,
): Promise<FileAction> {
  assertCurrent();
  if (dependencies.platform === 'web') {
    assertCurrent();
    dependencies.downloadWeb(result);
    return { kind: 'DOWNLOADED', message: 'O download foi iniciado pelo navegador.' };
  }
  const available = await dependencies.isSharingAvailable();
  assertCurrent();
  if (!available) throw new Error('O compartilhamento não está disponível neste dispositivo.');
  let file: ExportTemporaryFile | null = null;
  try {
    assertCurrent();
    file = dependencies.createTemporaryFile(result);
    assertCurrent();
    await dependencies.share(file.uri);
    dependencies.retainAfterShare(file);
    file = null;
    return {
      kind: 'SHARE_SHEET_OPENED',
      message:
        'O menu de compartilhamento foi fechado. O aplicativo não consegue confirmar se uma cópia foi salva; o temporário será retido por até 24 horas.',
    };
  } finally {
    // Before hand-off, a failure or invalidation leaves no abandoned temporary.
    if (file) safelyDelete(file);
  }
}

const nativeDependencies: ExportFileDependencies = {
  platform: Platform.OS,
  downloadWeb(result) {
    const blob = new Blob([result.json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = result.fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
  isSharingAvailable: Sharing.isAvailableAsync,
  createTemporaryFile(result) {
    cleanupExpiredExportFiles();
    const file = new File(
      Paths.cache,
      `${TEMPORARY_PREFIX}${result.operationId}-${Date.now()}-${result.fileName}`,
    );
    try {
      if (file.exists) file.delete();
      file.create();
      file.write(result.json);
      protectedTemporaryUris.add(file.uri);
      return file;
    } catch (error) {
      if (file.exists) safelyDelete(file);
      throw error;
    }
  },
  share: (uri) =>
    Sharing.shareAsync(uri, {
      mimeType: 'application/json',
      dialogTitle: 'Salvar ou compartilhar exportação JSON',
      UTI: 'public.json',
    }),
  retainAfterShare(file) {
    setTimeout(() => safelyDelete(file), RETENTION_MS);
  },
};

function safelyDelete(file: ExportTemporaryFile) {
  try {
    file.delete();
  } catch {
    /* Cache cleanup is best effort and restricted to this operation's file. */
  }
  protectedTemporaryUris.delete(file.uri);
}

/** Remove arquivos temporários de exportação que já passaram de 24 horas no cache nativo. */
export function cleanupExpiredExportFiles(now = Date.now()) {
  if (Platform.OS === 'web') return;
  try {
    for (const entry of Paths.cache.list()) {
      if (
        !(entry instanceof File) ||
        !entry.name.startsWith(TEMPORARY_PREFIX) ||
        protectedTemporaryUris.has(entry.uri)
      ) {
        continue;
      }
      if (entry.modificationTime !== null && now - entry.modificationTime >= RETENTION_MS) {
        entry.delete();
      }
    }
  } catch {
    /* A cleanup failure must not delete unrelated cache files or mask normal app startup. */
  }
}
