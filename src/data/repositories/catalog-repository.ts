import {
  tcdfAnalystNoticeV2,
  tcdfAnalystNoticeV2Import,
  tcdfAnalystSyllabusNodes,
} from '@/data/tcdf-analista-v2';
import { tcegoA01Notice, tcegoA01NoticeImport, tcegoA01SyllabusNodes } from '@/data/tcego-a01-2026';
import type { NoticeImport, OfficialNotice, SyllabusNode, UUID } from '@/domain/models';
import { supabase } from '@/lib/supabase';
import { readAllPages } from './pagination';

export type OfficialCatalog = {
  notice: OfficialNotice;
  noticeImport: NoticeImport;
  nodes: SyllabusNode[];
  source: 'SUPABASE' | 'LOCAL_FALLBACK';
};

export class RepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RepositoryError';
  }
}

export const localOfficialCatalog: OfficialCatalog = {
  notice: tcdfAnalystNoticeV2,
  noticeImport: tcdfAnalystNoticeV2Import,
  nodes: [...tcdfAnalystSyllabusNodes],
  source: 'LOCAL_FALLBACK',
};

export const localTcegoCatalog: OfficialCatalog = { notice: tcegoA01Notice, noticeImport: tcegoA01NoticeImport, nodes: [...tcegoA01SyllabusNodes], source: 'LOCAL_FALLBACK' };
export type CatalogKey = 'TCDF_ANALYST_V2' | 'TCEGO_A01_2026';
export const localCatalogs: Readonly<Record<CatalogKey, OfficialCatalog>> = { TCDF_ANALYST_V2: localOfficialCatalog, TCEGO_A01_2026: localTcegoCatalog };

export async function getApprovedOfficialCatalog(stableKey: string = tcdfAnalystNoticeV2.stableKey): Promise<OfficialCatalog> {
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
  const expected = localCatalogs[stableKey === tcegoA01Notice.stableKey ? 'TCEGO_A01_2026' : 'TCDF_ANALYST_V2'].nodes.length;
  if (nodeRows.length !== expected) throw new RepositoryError(`O catálogo remoto retornou ${nodeRows.length} de ${expected} nós esperados para o concurso selecionado.`);

  return {
    notice: mapNotice(noticeRow),
    noticeImport: mapNoticeImport(importRow),
    nodes: nodeRows.map(mapNode),
    source: 'SUPABASE',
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
