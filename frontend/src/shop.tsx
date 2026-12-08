import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api, errorMessage, post, type CartItem, type User } from './api'
import { ShopContext } from './useShop'

const storageKey = 'checkpoint-cart'

function readCart(): CartItem[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (!Array.isArray(value)) return []
    return value.filter((line): line is CartItem =>
      Number.isInteger(line?.offerId) && line.offerId > 0 &&
      Number.isInteger(line.quantity) && line.quantity >= 1 && line.quantity <= 5,
    ).filter((line, index, list) => list.findIndex(item => item.offerId === line.offerId) === index).slice(0, 25)
  } catch {
    return []
  }
}

export function ShopProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState(readCart)
  const [user, setSessionUser] = useState<User | null>()
  const [authError, setAuthError] = useState('')
  const [sessionRevision, setSessionRevision] = useState(0)
  const sessionRequest = useRef<AbortController | null>(null)

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(cart)) } catch { /* The cart remains usable in this tab. */ }
  }, [cart])

  useEffect(() => {
    const controller = new AbortController()
    sessionRequest.current = controller
    api<{ user: User | null }>('/auth/me', { signal: controller.signal }).then(
      result => { if (!controller.signal.aborted) setSessionUser(result.user) },
      error => { if (!controller.signal.aborted) setAuthError(errorMessage(error)) },
    )
    return () => controller.abort()
  }, [sessionRevision])

  function setUser(user: User | null) {
    sessionRequest.current?.abort()
    setAuthError('')
    setSessionUser(user)
  }

  function updateCart(offerId: number, quantity: number) {
    setCart(current => {
      const remaining = current.filter(item => item.offerId !== offerId)
      if (quantity <= 0) return remaining
      if (remaining.length >= 25) return current
      return [...remaining, { offerId, quantity: Math.min(quantity, 5) }].sort((a, b) => a.offerId - b.offerId)
    })
  }

  async function signOut() {
    await post('/auth/logout', {})
    setUser(null)
  }

  const refreshSession = () => {
    setAuthError('')
    setSessionRevision(current => current + 1)
  }

  return <ShopContext.Provider value={{
    cart, updateCart, clearCart: () => setCart([]), user, setUser, authError, refreshSession, signOut,
  }}>{children}</ShopContext.Provider>
}
