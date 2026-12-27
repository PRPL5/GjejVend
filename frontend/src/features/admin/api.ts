import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from '@/api/http'
import type { components } from '@/api/generated/schema'
import { DAYS_NEEDED, type Day } from '@/features/earnings/days'
import { getAccessToken } from '@/lib/auth'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env'
import { change, useOptimisticMutation } from '@/lib/optimistic'
import { editList, usePagedList } from '@/lib/paging'

type Schemas = components['schemas']

const keys = {
  settings: ['admin', 'settings'] as const,
  payouts: ['admin', 'payouts'] as const,
  verifications: ['admin', 'verifications'] as const,
  reports: ['admin', 'reports'] as const,
}

export type PayoutStatus = components['schemas']['PayoutStatus']
export type VerificationStatus = components['schemas']['VerificationRequestStatus']
export type ReportStatus = components['schemas']['ReportStatus']
export type ReportAction = components['schemas']['ReportAction']

export function useAdminSettings() {
  return useQuery({
    queryKey: keys.settings,
    queryFn: () => unwrap(api.GET('/api/admin/settings')),
    retry: false,
  })
}

export function useSetCommissionRate() {
  return useOptimisticMutation({
    mutationKey: keys.settings,
    mutationFn: (rate: number) =>
      unwrap(api.PUT('/api/admin/settings/commission-rate', { body: { rate } })),
    changes: (commissionRate) => [
      change<Schemas['PlatformSettingsView']>(keys.settings, (settings) => ({
        ...settings,
        commissionRate,
      })),
    ],
    refresh: [keys.settings],
    meta: { success: 'admin.saved' },
  })
}

export function useSetRefundPolicy() {
  return useOptimisticMutation({
    mutationKey: keys.settings,
    mutationFn: (policy: string) =>
      unwrap(api.PUT('/api/admin/settings/refund-policy', { body: { policy } })),
    changes: (refundPolicy) => [
      change<Schemas['PlatformSettingsView']>(keys.settings, (settings) => ({
        ...settings,
        refundPolicy,
      })),
    ],
    refresh: [keys.settings],
    meta: { success: 'admin.saved' },
  })
}

export function useCommissionSummary(from: string, to: string) {
  return useQuery({
    queryKey: ['admin', 'commission-summary', from, to],
    queryFn: () =>
      unwrap(api.GET('/api/admin/commission-summary', { params: { query: { from, to } } })),
    retry: false,
  })
}

export function useCommissionDaily() {
  return useQuery({
    queryKey: ['admin', 'commission-summary', 'daily'],
    queryFn: async () =>
      (await unwrap(
        api.GET('/api/admin/commission-summary/daily', {
          params: { query: { days: DAYS_NEEDED } },
        }),
      )) as Day[],
    retry: false,
  })
}

export function useAdminPayouts(status: PayoutStatus | undefined) {
  return usePagedList(
    [...keys.payouts, 'list', status ?? 'all'],
    (paging) => unwrap(api.GET('/api/admin/payouts', { params: { query: { status, ...paging } } })),
    { retry: false },
  )
}

export function useRunPayouts() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (period: { periodStart: string; periodEnd: string }) =>
      unwrap(api.POST('/api/admin/payouts/run', { body: period })),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.payouts }),
  })
}

export function useVerifications(status: VerificationStatus) {
  return usePagedList(
    [...keys.verifications, status],
    (paging) =>
      unwrap(api.GET('/api/admin/verifications', { params: { query: { status, ...paging } } })),
    { retry: false },
  )
}

export function useOpenDocument() {
  return useMutation({
    mutationFn: async (path: string) => {
      const base = `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1`
      const response = await fetch(`${base}/object/sign/verification-documents/${path}`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${(await getAccessToken()) ?? SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ expiresIn: 60 }),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const { signedURL } = (await response.json()) as { signedURL: string }
      return `${base}${signedURL}`
    },
    onSuccess: (url) => window.open(url, '_blank', 'noopener,noreferrer'),
  })
}

export function usePayoutBalances() {
  return usePagedList(
    [...keys.payouts, 'balances'],
    (paging) => unwrap(api.GET('/api/admin/payouts/balances', { params: { query: paging } })),
    { retry: false },
  )
}

export function useRecordPayout() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: components['schemas']['RecordPayoutRequest']) =>
      unwrap(api.POST('/api/admin/payouts/record', { body })),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.payouts }),
  })
}

export function useReviewVerification() {
  return useOptimisticMutation({
    mutationKey: keys.verifications,
    mutationFn: (input: { id: string; approve: boolean; notes?: string }) =>
      unwrap(
        api.POST('/api/admin/verifications/{id}/review', {
          params: { path: { id: input.id } },
          body: { approve: input.approve, notes: input.notes },
        }),
      ),
    changes: ({ id, approve, notes }) => [
      change(
        keys.verifications,
        editList<Schemas['VerificationItem']>((items) =>
          items.map((item) =>
            item.id === id
              ? { ...item, status: approve ? 'Approved' : 'Rejected', reviewNotes: notes }
              : item,
          ),
        ),
      ),
    ],
    refresh: [keys.verifications],
  })
}

export function useReports(status: ReportStatus) {
  return usePagedList(
    [...keys.reports, status],
    (paging) => unwrap(api.GET('/api/admin/reports', { params: { query: { status, ...paging } } })),
    { retry: false },
  )
}

export function useResolveReport() {
  return useOptimisticMutation({
    mutationKey: keys.reports,
    mutationFn: (input: { id: string; action: ReportAction; resolution: string }) =>
      unwrap(
        api.POST('/api/admin/reports/{id}/resolve', {
          params: { path: { id: input.id } },
          body: { action: input.action, resolution: input.resolution },
        }),
      ),
    changes: ({ id, action, resolution }) => [
      change(
        keys.reports,
        editList<Schemas['ReportItem']>((items) =>
          items.map((item) =>
            item.id === id
              ? { ...item, status: action === 'Dismiss' ? 'Dismissed' : 'Resolved', resolution }
              : item,
          ),
        ),
      ),
    ],
    refresh: [keys.reports],
  })
}

export interface AuditFilters {
  entityType?: string
  actorId?: string
  from?: string
  to?: string
  page: number
}

export function useAuditLogs(filters: AuditFilters) {
  return useQuery({
    queryKey: ['admin', 'audit', filters],
    queryFn: () =>
      unwrap(api.GET('/api/admin/audit-logs', { params: { query: { ...filters, pageSize: 25 } } })),
    retry: false,
    placeholderData: (previous) => previous,
  })
}
