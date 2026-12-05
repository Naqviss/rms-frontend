import { api } from '@/services/api/client'

export type ContactInput = {
  name: string
  email: string
  subject: string
  message: string
}

type ContactReceipt = { id: string; created_at: string }

export type ContactInquiry = ContactInput & ContactReceipt & { forwarded_at: string | null }

export const submitContact = (input: ContactInput) =>
  api.post<ContactReceipt>('/contact', input, { anonymous: true, unscoped: true })

export const listContactInquiries = (page: number) =>
  api.page<ContactInquiry>('/platform/inquiries/contact', {
    unscoped: true,
    query: { page, page_size: 20, pagination_type: 'offset', sort_order: 'desc' },
  })
