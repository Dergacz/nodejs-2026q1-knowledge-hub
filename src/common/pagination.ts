export interface PaginationQuery {
  page?: string;
  limit?: string;
  sortBy?: string;
  order?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export function applyPaginationAndSorting<T>(
  items: T[],
  query: PaginationQuery,
): T[] | PaginatedResult<T> {
  const result = [...items];

  if (query.sortBy) {
    const order = query.order?.toLowerCase() === 'desc' ? -1 : 1;
    const key = query.sortBy as keyof T;
    result.sort((a, b) => {
      const aVal = a[key];
      const bVal = b[key];
      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return order;
      if (bVal == null) return -order;
      if (aVal < bVal) return -1 * order;
      if (aVal > bVal) return 1 * order;
      return 0;
    });
  }

  if (query.page !== undefined || query.limit !== undefined) {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.max(1, parseInt(query.limit, 10) || 10);
    const total = result.length;
    const start = (page - 1) * limit;
    const data = result.slice(start, start + limit);
    return { data, total, page, limit };
  }

  return result;
}
