import {
  useMutation,
  useQueryClient,
  type MutationMeta,
  type QueryKey,
} from '@tanstack/react-query'

type Change = { queryKey: QueryKey; exact?: boolean; update: (data: unknown) => unknown }

export const change = <T>(queryKey: QueryKey, update: (data: T) => T): Change => ({
  queryKey,
  update: (data) => (data === undefined ? undefined : update(data as T)),
})

const NEW_ID = 'new-'
export const newId = () => `${NEW_ID}${crypto.randomUUID()}`
export const isNew = (id: string | undefined) => id?.startsWith(NEW_ID) ?? false

export function useOptimisticMutation<TInput, TResult>({
  mutationKey,
  mutationFn,
  changes,
  refresh,
  meta,
}: {
  mutationKey: QueryKey
  mutationFn: (input: TInput) => Promise<TResult>
  changes: (input: TInput) => Change[]
  refresh: QueryKey[]
  meta?: MutationMeta
}) {
  const client = useQueryClient()
  return useMutation({
    mutationKey,
    scope: { id: JSON.stringify(mutationKey) },
    mutationFn,
    meta,
    onMutate: async (input) => {
      const edits = changes(input)
      await Promise.all(
        edits.map(({ queryKey, exact }) => client.cancelQueries({ queryKey, exact })),
      )
      const before = edits.flatMap(({ queryKey, exact }) =>
        client.getQueriesData({ queryKey, exact }),
      )
      for (const { queryKey, exact, update } of edits)
        client.setQueriesData({ queryKey, exact }, update)
      return before
    },
    onError: (_error, _input, before) =>
      before?.forEach(([queryKey, data]) => client.setQueryData(queryKey, data)),
    onSettled: async () => {
      if (client.isMutating({ mutationKey }) > 1) return
      await Promise.all(refresh.map((queryKey) => client.invalidateQueries({ queryKey })))
    },
  })
}
