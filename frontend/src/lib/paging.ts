import {
  useInfiniteQuery,
  type InfiniteData,
  type QueryKey,
  type UseInfiniteQueryOptions,
} from '@tanstack/react-query'

export type Paged<T> = {
  items?: T[] | null
  page?: number
  pageSize?: number
  total?: number
}

type Pages<T> = InfiniteData<Paged<T>, number>
type Paging = { Page: number; PageSize: number }
type Options<T> = Pick<
  UseInfiniteQueryOptions<Paged<T>, Error, unknown, QueryKey, number>,
  'enabled' | 'refetchInterval' | 'retry'
> & { pageSize?: number }

export const PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 200

const itemsOf = <T>(data: Pages<T>) => data.pages.flatMap((page) => page.items ?? [])

const toList = <T>(data: Pages<T>) => ({
  items: itemsOf(data),
  total: data.pages[0]?.total ?? 0,
})

export function usePagedList<T>(
  queryKey: QueryKey,
  fetchPage: (paging: Paging) => Promise<Paged<T>>,
  { pageSize = PAGE_SIZE, ...options }: Options<T> = {},
) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage({ Page: pageParam, PageSize: pageSize }),
    initialPageParam: 1,
    getNextPageParam: (last: Paged<T>, _pages, page) =>
      page * pageSize < (last.total ?? 0) ? page + 1 : undefined,
    select: toList<T>,
    ...options,
  })
}

export const editList =
  <T>(edit: (items: T[]) => T[]) =>
  (data: Pages<T>): Pages<T> => {
    const before = itemsOf(data)
    const after = edit(before)
    const last = data.pages.length - 1
    let start = 0
    return {
      ...data,
      pages: data.pages.map((page, index) => {
        const end = index === last ? undefined : start + (page.items?.length ?? 0)
        const items = after.slice(start, end)
        start = end ?? start
        return { ...page, items, total: (page.total ?? 0) + after.length - before.length }
      }),
    }
  }
