import { ArrowRight, Check, CircleCheck, CreditCard, KeyRound, LockKeyhole, ShoppingCart, Trash2 } from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, errorMessage, money, post, useResource, type Order, type Quote, type User } from './api'
import { Cover, Empty, Notice, Skeleton } from './storefront'
import { useShop } from './useShop'

export function Protected({ children }: { children: ReactNode }) {
  const { user, authError, refreshSession } = useShop()
  const location = useLocation()
  if (authError && user === undefined) return <div className="container page"><Notice action={<button onClick={refreshSession}>Retry</button>}>{authError}</Notice></div>
  if (user === undefined) return <div className="container page"><Skeleton type="panel" /></div>
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />
  return children
}

export function Auth({ register = false }: { register?: boolean }) {
  const { user, setUser } = useShop()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const next = params.get('next') ?? ''
  const destination = /^\/(checkout|orders(?:\/[a-f0-9]{32})?)$/.test(next) ? next : '/store'
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  if (user) return <Navigate to={destination} replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    const form = Object.fromEntries(new FormData(event.currentTarget))
    try {
      const { user: account } = await post<{ user: User }>(register ? '/auth/register' : '/auth/login', form)
      setUser(account)
      navigate(destination, { replace: true })
    } catch (problem) {
      setError(errorMessage(problem))
    } finally {
      setPending(false)
    }
  }
  return <div className="container page">
    <section className="panel auth-panel">
      <span className="section-icon"><LockKeyhole /></span>
      <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
      <p>{destination === '/checkout' ? 'Sign in or create an account to finish checkout.' : 'Access your orders and demo game keys.'}</p>
      {error && <Notice>{error}</Notice>}
      <form className="auth-form" onSubmit={submit}>
        {register && <label>Name<input name="name" autoComplete="name" required maxLength={60} placeholder="Your name" /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" /></label>
        <label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'}
          required minLength={register ? 8 : undefined} maxLength={72} placeholder={register ? 'At least 8 characters' : 'Your password'} /></label>
        <button className="button primary" disabled={pending}>{pending ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <ArrowRight size={18} /></button>
      </form>
      <p>{register ? 'Already have an account?' : 'New to Checkpoint?'} <Link to={`${register ? '/login' : '/register'}${next ? `?next=${encodeURIComponent(next)}` : ''}`}>
        {register ? 'Sign in' : 'Create an account'}</Link></p>
    </section>
  </div>
}

type CheckoutAttempt = { requestKey: string; expectedTotal: number }

function savedAttempt(storageKey: string): CheckoutAttempt | null {
  if (!storageKey) return null
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    return stored && typeof stored.requestKey === 'string' && /^[a-f0-9-]{32,40}$/.test(stored.requestKey)
      && Number.isInteger(stored.expectedTotal) && stored.expectedTotal >= 0 ? stored : null
  } catch {
    return null
  }
}

export function CartPage({ checkout = false }: { checkout?: boolean }) {
  const { cart, updateCart, clearCart, user, setUser } = useShop()
  const quote = useResource<Quote>('/cart/quote', JSON.stringify({ items: cart }))
  const navigate = useNavigate()
  const storageKey = checkout && user ? `checkpoint-checkout-v2:${user.id}:${JSON.stringify(cart)}` : ''
  const [attempt, setAttempt] = useState(() => savedAttempt(storageKey))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)

  function rememberAttempt(next: CheckoutAttempt | null) {
    setAttempt(next)
    if (!storageKey) return
    try {
      if (next) sessionStorage.setItem(storageKey, JSON.stringify(next))
      else sessionStorage.removeItem(storageKey)
    } catch { /* The in-memory attempt still protects same-page retries. */ }
  }

  async function pay() {
    if (submitting.current || !user) return
    const confirmed = attempt ?? (quote.data?.available
      ? { requestKey: crypto.randomUUID(), expectedTotal: quote.data.total }
      : null)
    if (!confirmed) return
    submitting.current = true
    rememberAttempt(confirmed)
    setPending(true)
    setError('')
    try {
      const result = await post<{ orderId: string }>('/checkout', { items: cart, ...confirmed })
      rememberAttempt(null)
      clearCart()
      navigate(`/orders/${result.orderId}`, { replace: true, state: { purchased: true } })
    } catch (problem) {
      setError(errorMessage(problem))
      if (problem instanceof ApiError) {
        if (problem.status === 401) setUser(null)
        if (problem.status >= 400 && problem.status < 500 && ![401, 408, 429].includes(problem.status)) {
          rememberAttempt(null)
        }
        if (problem.status === 409) quote.retry()
      }
    } finally {
      submitting.current = false
      setPending(false)
    }
  }
  return <div className="container page">
    <p className="breadcrumbs"><Link to="/">Home</Link> / <Link to="/cart">Cart</Link>{checkout && ' / Checkout'}</p>
    <div className="page-heading"><span className="section-icon">{checkout ? <CreditCard /> : <ShoppingCart />}</span>
      <div><h1>{checkout ? 'Checkout' : 'Shopping cart'}</h1><p>{checkout ? 'Review your order and confirm your simulated payment.' : 'Review your seller offers before checkout.'}</p></div></div>
    {!cart.length ? <Empty title="Your cart is empty" action={<Link className="button primary" to="/store">Explore the store</Link>}>Find a game and select a seller offer to get started.</Empty> : <>
      {quote.loading && <Skeleton type="panel" />}
      {quote.error && <Notice action={<button onClick={quote.retry}>Retry</button>}>{quote.error}</Notice>}
      {quote.data && <div className="commerce-layout">
        <div className="cart-lines">
          {quote.data.items.map(item => <article className="panel cart-line" key={item.offerId}>
            <Cover src={item.cover} name={item.name} />
            <div className="cart-label">
              <h2>{item.slug ? <Link to={`/product/${item.slug}`}>{item.name}</Link> : item.name}</h2>
              <p>{[item.platform, item.region, item.seller].filter(Boolean).join(' · ')}</p>
              {!item.available && <span className="stock unavailable">Only {item.stock} available</span>}
            </div>
            <div className="cart-controls">
              <strong>{item.price === null ? '—' : money(item.price * item.quantity)}</strong>
              {checkout ? <span>Qty {item.quantity}</span> : <>
                <select aria-label={`Quantity for ${item.name} from ${item.seller ?? 'seller'}`} value={item.quantity}
                  onChange={event => updateCart(item.offerId, Number(event.target.value))}>
                  {Array.from({ length: Math.max(item.quantity, Math.min(5, item.stock)) }, (_, index) => index + 1)
                    .map(value => <option key={value} value={value} disabled={value > item.stock}>{value}</option>)}
                </select>
                <button className="icon-button" aria-label={`Remove ${item.name} from cart`} onClick={() => updateCart(item.offerId, 0)}><Trash2 size={18} /></button>
              </>}
            </div>
          </article>)}
        </div>
        <aside className="panel order-summary"><h2>Order summary</h2>
          <div className="summary-row"><span>{cart.reduce((sum, item) => sum + item.quantity, 0)} items</span><span>{money(quote.data.total)}</span></div>
          <div className="summary-total"><strong>Total</strong><strong>{money(quote.data.total)}</strong></div>
          {error && <Notice>{error}</Notice>}
          {!quote.data.available && !attempt && <p className="unavailable">Adjust unavailable offers before continuing.</p>}
          {checkout ? <>
            <p className="payment-note"><LockKeyhole size={17} />Demo payment. No payment details required.</p>
            {attempt && !pending && <p className="payment-note">Confirm the previous total of {money(attempt.expectedTotal)}.</p>}
            <button type="button" className="button primary" onClick={pay} disabled={pending || (!attempt && !quote.data.available)}>
              {pending ? 'Checking order…' : attempt ? 'Retry order confirmation' : 'Pay in demo mode'} <ArrowRight size={18} />
            </button>
            <Link to="/cart">Edit cart</Link>
          </> : quote.data.available && <Link className="button primary" to="/checkout">Continue to checkout <ArrowRight size={18} /></Link>}
        </aside>
      </div>}
    </>}
  </div>
}

function KeyRow({ item }: { item: Order['items'][number] }) {
  const [copy, setCopy] = useState('')
  return <div className="key-row"><KeyRound size={20} /><div><strong>{item.product_name}</strong><small>{item.seller_name} · {money(item.unit_price)}</small></div>
    <code>{item.demo_key}</code>
    <button className="button secondary compact" onClick={async () => {
      try { await navigator.clipboard.writeText(item.demo_key); setCopy('Copied') }
      catch { setCopy('Select the key to copy') }
    }}>{copy === 'Copied' && <Check size={16} />}{copy || 'Copy key'}</button>
  </div>
}

function OrderCard({ order, single }: { order: Order; single: boolean }) {
  return <article className="panel order-card">
    <div className="order-top"><div><h2>{single ? 'Your demo keys' : `Order #${order.id.slice(0, 8).toUpperCase()}`}</h2>
      <p>{new Date(order.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</p></div>
      <span className="stock"><CircleCheck size={15} /> Paid</span><strong>{money(order.total)}</strong></div>
    {order.items.map(item => <KeyRow key={item.demo_key} item={item} />)}
  </article>
}

export function OrdersPage() {
  const { orderId } = useParams()
  const location = useLocation()
  const result = useResource<Order[] | Order>(orderId ? `/orders/${encodeURIComponent(orderId)}` : '/orders')
  const purchases = result.data ? (Array.isArray(result.data) ? result.data : [result.data]) : []
  const purchased = Boolean(orderId && location.state?.purchased)
  return <div className="container page">
    <p className="breadcrumbs"><Link to="/">Home</Link> / <Link to="/orders">Orders</Link>{orderId && ' / Details'}</p>
    <div className="page-heading"><span className="section-icon">{purchased ? <CircleCheck /> : <KeyRound />}</span>
      <div><h1>{purchased ? 'Order confirmed' : orderId ? 'Order details' : 'Order history'}</h1>
      <p>{purchased ? 'Your simulated payment is complete. Your demo keys are below.' : 'View your past orders and demo digital keys.'}</p></div>
    </div>
    {result.loading && <Skeleton type="panel" />}
    {result.error && <Notice action={<button onClick={result.retry}>Retry</button>}>{result.error}</Notice>}
    {result.data && (purchases.length
      ? <div className="order-list">{purchases.map(order => <OrderCard key={order.id} order={order} single={Boolean(orderId)} />)}</div>
      : <Empty title="No orders yet" action={<Link className="button primary" to="/store">Explore the store</Link>}>Your purchases and demo keys will appear here.</Empty>)}
    {result.data && orderId && <div className="order-actions"><Link className="button secondary" to="/orders">View order history</Link><Link className="button primary" to="/store">Keep shopping</Link></div>}
  </div>
}
