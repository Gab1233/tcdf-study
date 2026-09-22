import { tcegoA01Notice, tcegoA01SyllabusNodes } from '@/data/tcego-a01-2026';
import { tcegoStudyCatalogImport, tcegoStudyCatalogNodes, tcegoStudyCatalogV12Nodes } from '@/data/tcego-study-catalog';
import type { NoticeImport, OfficialNotice, SyllabusNode, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { readAllPages } from './pagination';

export type OfficialCatalog = {
  notice: OfficialNotice;
  noticeImport: NoticeImport;
  nodes: SyllabusNode[];
  source: 'SUPABASE' | 'LOCAL_FALLBACK';
  studyUnitsAvailable?: boolean;
  pendingStudyCatalogUpdate?: '01200' | '01300' | null;
};

export class RepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RepositoryError';
  }
}

export const localTcegoCatalog: OfficialCatalog = { notice: tcegoA01Notice, noticeImport: tcegoStudyCatalogImport, nodes: [...tcegoStudyCatalogNodes], source: 'LOCAL_FALLBACK', studyUnitsAvailable: false };

/** Accept only complete, known catalogue versions; a partial update is not an older version. */
export function validateStudyCatalogVersion(rows: readonly Record<string, unknown>[]): 'ORIGINAL' | '01200' | '01300' {
  const hasStudyFlag = rows.some((row) => Object.prototype.hasOwnProperty.call(row, 'active_for_study'));
  const version = !hasStudyFlag ? 'ORIGINAL' : rows.length === tcegoStudyCatalogV12Nodes.length ? '01200' : '01300';
  const expected: readonly SyllabusNode[] = version === 'ORIGINAL' ? tcegoA01SyllabusNodes : version === '01200' ? tcegoStudyCatalogV12Nodes : tcegoStudyCatalogNodes;
  const byId = new Map(rows.map((row) => [row.id, row]));
  if (byId.size !== rows.length || rows.length !== expected.length) throw new RepositoryError('O catálogo remoto está incompleto. Confira a atualização do catálogo antes de configurar os novos itens.');
  for (const node of expected) {
    const row = byId.get(node.id);
    if (!row || row.stable_key !== node.stableKey || row.parent_id !== node.parentId || row.kind !== node.kind
      || row.raw_source_text !== node.rawSourceText || row.canonical_text !== node.canonicalText || row.raw_source_text_hash !== node.rawSourceTextHash
      || row.order_path !== node.orderPath || row.position !== node.position || row.depth !== node.depth
      || (hasStudyFlag && row.active_for_study !== (node.activeForStudy !== false))) {
      throw new RepositoryError('A versão do catálogo remoto não corresponde à estrutura de estudo validada. Atualize o catálogo e tente novamente.');
    }
  }
  return version;
}

export function validateStudyCatalogRows(rows: readonly Record<string, unknown>[]): boolean {
  return validateStudyCatalogVersion(rows) !== 'ORIGINAL';
}

export async function getApprovedOfficialCatalog(stableKey: string = tcegoA01Notice.stableKey): Promise<OfficialCatalog> {
  if (!supabase) throw new RepositoryError('Supabase não configurado. Exibindo o catálogo local validado.');
  const client = supabase;

  const { data: noticeRow, error: noticeError } = await supabase
    .from('official_notices')
    .select('*')
    .eq('stable_key', stableKey)
    .maybeSingle();
  if (noticeError) throw new RepositoryError('Não foi possível carregar o edital aprovado do Supabase.');
  if (!noticeRow) throw new RepositoryError('O catálogo aprovado ainda não foi carregado no Supabase.');

  const { data: importRow, error: importError } = await supabase
    .from('notice_imports')
    .select('*')
    .eq('official_notice_id', noticeRow.id)
    .eq('execution_status', 'SUCCEEDED')
    .eq('review_status', 'APPROVED')
    .order('finished_at', { ascending: false })
    .limit(1)
    .single();
  if (importError) throw new RepositoryError('Não foi possível confirmar a importação aprovada do edital.');

  let nodeRows: Record<string, unknown>[];
  try { nodeRows = await readAllPages<Record<string, unknown>>((from,to)=>client.from('syllabus_nodes').select('*').eq('official_notice_id', noticeRow.id).order('order_path').range(from,to)); }
  catch { throw new RepositoryError('Não foi possível carregar a estrutura oficial completa do edital.'); }
  if (stableKey !== tcegoA01Notice.stableKey) throw new RepositoryError('Este aplicativo aceita somente o catálogo TCE-GO A01.');
  const version = validateStudyCatalogVersion(nodeRows);

  return {
    notice: mapNotice(noticeRow),
    noticeImport: mapNoticeImport(importRow),
    nodes: nodeRows.map(mapNode),
    source: 'SUPABASE',
    studyUnitsAvailable: version !== 'ORIGINAL',
    pendingStudyCatalogUpdate: version === 'ORIGINAL' ? '01200' : version === '01200' ? '01300' : null,
  };
}

function mapNotice(row: Record<string, unknown>): OfficialNotice {
  return {
    id: row.id as UUID,
    stableKey: row.stable_key as string,
    authority: row.authority as string,
    exam: row.exam as string,
    role: row.role as string,
    versionLabel: row.version_label as string,
    sourceFileName: row.source_file_name as string,
    sourceChecksumSha256: row.source_checksum_sha256 as string,
    supersedesNoticeId: row.supersedes_notice_id as UUID | null,
    createdAt: row.created_at as string,
  };
}

function mapNoticeImport(row: Record<string, unknown>): NoticeImport {
  return {
    id: row.id as UUID,
    officialNoticeId: row.official_notice_id as UUID,
    sourceChecksumSha256: row.source_checksum_sha256 as string,
    parserVersion: row.parser_version as string,
    stableKeyAlgorithmVersion: row.stable_key_algorithm_version as number,
    executionStatus: row.execution_status as NoticeImport['executionStatus'],
    reviewStatus: row.review_status as NoticeImport['reviewStatus'],
    startedAt: row.started_at as string | null,
    finishedAt: row.finished_at as string | null,
    reviewedAt: row.reviewed_at as string | null,
    reviewedBy: row.reviewed_by as string | null,
    reviewNote: row.review_note as string | null,
    insertedCount: row.inserted_count as number,
    updatedCount: row.updated_count as number,
    unchangedCount: row.unchanged_count as number,
    rejectedCount: row.rejected_count as number,
    technicalErrorSummary: row.technical_error_summary as string | null,
  };
}

function mapNode(row: Record<string, unknown>): SyllabusNode {
  return {
    id: row.id as UUID,
    activeForStudy: row.active_for_study !== false,
    officialNoticeId: row.official_notice_id as UUID,
    parentId: row.parent_id as UUID | null,
    stableKey: row.stable_key as string,
    kind: row.kind as SyllabusNode['kind'],
    originalReference: row.original_reference as string | null,
    rawSourceText: row.raw_source_text as string,
    canonicalText: row.canonical_text as string,
    position: row.position as number,
    depth: row.depth as number,
    orderPath: row.order_path as string,
    sourceStartLine: row.source_start_line as number,
    sourceEndLine: row.source_end_line as number,
    rawSourceTextHash: row.raw_source_text_hash as string,
    createdByImportId: row.created_by_import_id as UUID,
    lastSeenImportId: row.last_seen_import_id as UUID,
    provenance: {
      kind: row.provenance_kind as SyllabusNode['provenance']['kind'],
      sourceEntityId: row.provenance_source_entity_id as UUID | null,
      sourceField: row.provenance_source_field as string | null,
      methodologyVersion: row.provenance_methodology_version as string | null,
      recordedAt: row.provenance_recorded_at as string,
    },
  };
}
