export type ProviderInput = {
  id?: string
  full_name: string
  phone: string
  email: string
  schoolIds: string[]
  is_active: boolean
}
export type ProviderSchool = {
  id: string
  name: string
  code: string
  city: string | null
  is_active: boolean
  deleted_at: string | null
}
export type ProviderRecord = {
  id: string
  full_name: string
  phone: string | null
  email: string | null
  user_id: string | null
  school_id: string | null
  is_active: boolean
  deleted_at: string | null
  schoolIds: string[]
}
export type ProviderDirectory = { providers: ProviderRecord[]; schools: ProviderSchool[] }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const validProviderId = (id: unknown): id is string => typeof id === 'string' && uuid.test(id)
export function validateProviderInput(input: ProviderInput): ProviderInput {
  if (!input || (input.id !== undefined && !validProviderId(input.id))) throw new Error('Invalid service provider.')
  const name = typeof input.full_name === 'string' ? input.full_name.trim() : ''
  const phone = typeof input.phone === 'string' ? input.phone.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (!name || name.length > 150) throw new Error('Enter the service provider name.')
  if (!/^\+?[0-9 ()-]{7,25}$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/[^0-9]/g,''))) throw new Error('Enter a valid mobile number.')
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid login email.')
  if (!Array.isArray(input.schoolIds) || input.schoolIds.length > 1000 || !input.schoolIds.every(validProviderId) || typeof input.is_active !== 'boolean') throw new Error('Choose valid schools and account status.')
  return {id:input.id,full_name:name,phone,email,schoolIds:[...new Set(input.schoolIds)],is_active:input.is_active}
}
