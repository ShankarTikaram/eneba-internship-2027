import { useEffect, useState } from 'react'

export type Product = {
  id: number
  slug: string
  name: string
  platform: string
  region: string
  genre: string
  description: string
  cover: string
  list_price: number
  price: number | null
}
export type Offer = { id: number; price: number; stock: number; seller: string; rating: number }
export type ProductDetail = Product & { offers: Offer[] }
export type Banner = { title: string; subtitle: string; image: string; cta: string; href: string }
export type Shelf = { title: string; subtitle: string; products: Product[] }
export type Filters = { platforms: string[]; regions: string[] }
export type User = { id: string; name: string; email: string }
export type CartItem = { offerId: number; quantity: number }
export type QuoteItem = CartItem & {
  price: number | null; stock: number; name: string; slug?: string; cover?: string
  platform?: string; region?: string; seller?: string; available: boolean
}
export type Quote = { items: QuoteItem[]; total: number; available: boolean }
export type Order = {
  id: string
  total: number
  status: 'paid'
  created_at: string
  items: { product_name: string; seller_name: string; unit_price: number; demo_key: string }[]
}

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch('/api' + path, { credentials: 'same-origin', ...init })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result || !('data' in result)) {
    throw new ApiError(result?.error?.message ?? 'Could not reach the store. Please try again.', response.status)
  }
  return result.data as T
}

export function post<T>(path: string, body: object): Promise<T> {
  return api<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
}

type Resource<T> =
  | { loading: true; data?: undefined; error?: undefined }
  | { loading: false; data: T; error?: undefined }
  | { loading: false; data?: undefined; error: string }

export function useResource<T>(path: string, body?: string) {
  const [revision, setRevision] = useState(0)
  const key = JSON.stringify([path, body, revision])
  const [result, setResult] = useState<{ key: string; resource: Resource<T> }>()
  useEffect(() => {
    const controller = new AbortController()
    const request = body === undefined ? undefined : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    }
    api<T>(path, { ...request, signal: controller.signal }).then(
      data => {
        if (!controller.signal.aborted) {
          setResult({ key, resource: { loading: false, data } })
        }
      },
      error => {
        if (!controller.signal.aborted) {
          setResult({ key, resource: { loading: false, error: errorMessage(error) } })
        }
      },
    )
    return () => controller.abort()
  }, [path, body, key])
  const resource: Resource<T> = result?.key === key ? result.resource : { loading: true }
  return { ...resource, retry: () => setRevision(value => value + 1) }
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'Could not reach the store. Please try again.'
}

export const money = (cents: number) => new Intl.NumberFormat('en-IE', {
  style: 'currency', currency: 'EUR',
}).format(cents / 100)
