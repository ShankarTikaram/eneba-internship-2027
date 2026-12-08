import { createContext, useContext } from 'react'
import type { CartItem, User } from './api'

type Shop = {
  cart: CartItem[]
  updateCart: (offerId: number, quantity: number) => void
  clearCart: () => void
  user: User | null | undefined
  authError: string
  refreshSession: () => void
  setUser: (user: User | null) => void
  signOut: () => Promise<void>
}

export const ShopContext = createContext<Shop | null>(null)

export function useShop() {
  const shop = useContext(ShopContext)
  if (!shop) throw new Error('ShopProvider is required.')
  return shop
}
