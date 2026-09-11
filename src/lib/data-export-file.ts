import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { ExportResult } from '@/domain/data-export-controller';

export type FileAction = { kind: 'DOWNLOADED' | 'SHARE_SHEET_OPENED'; message: string };

export async function saveOrShareExport(result: ExportResult): Promise<FileAction> {
  if (Platform.OS === 'web') {
    const blob = new Blob([result.json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = result.fileName; anchor.style.display = 'none';
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return { kind: 'DOWNLOADED', message: 'O download foi iniciado pelo navegador.' };
  }
  if (!await Sharing.isAvailableAsync()) throw new Error('O compartilhamento não está disponível neste dispositivo.');
  const file = new File(Paths.cache, result.fileName);
  if (file.exists) file.delete();
  file.create();
  file.write(result.json);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Salvar ou compartilhar exportação JSON', UTI: 'public.json' });
  return { kind: 'SHARE_SHEET_OPENED', message: 'O menu de compartilhamento foi fechado. O aplicativo não consegue confirmar se uma cópia foi salva.' };
}
