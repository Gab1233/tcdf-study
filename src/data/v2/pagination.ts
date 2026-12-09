export const DEFAULT_PAGE_SIZE = 500;

/** Reads every page. The query factory must include filters and a deterministic unique ordering. */
export async function readAllPages<T>(
  queryPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  pageSize = DEFAULT_PAGE_SIZE,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await queryPage(from, from + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
