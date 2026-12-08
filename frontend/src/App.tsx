import { Gamepad2, Grid2X2, LogOut, Search, ShoppingCart, Tag, UserRound, Zap } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { errorMessage } from './api'
import { Auth, CartPage, OrdersPage, Protected } from './commerce'
import { ShopProvider } from './shop'
import { Empty, Home, Notice, ProductPage, Store } from './storefront'
import { useShop } from './useShop'

function Brand() {
  return <Link className="brand" to="/" aria-label="Checkpoint home"><span className="brand-mark"><Gamepad2 /></span>checkpoint<span>.</span></Link>
}

function SearchBox({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial)
  const navigate = useNavigate()
  function search(event: FormEvent) {
    event.preventDefault()
    const term = value.trim()
    navigate(term ? `/store?q=${encodeURIComponent(term)}` : '/store')
  }
  return <form className="search" role="search" onSubmit={search}>
    <button type="submit" aria-label="Search games"><Search size={20} /></button>
    <input type="search" value={value} onChange={event => setValue(event.target.value)} aria-label="Search by game name"
      placeholder="Search for a game…" maxLength={100} />
  </form>
}

function Header() {
  const { cart, user, signOut } = useShop()
  const { pathname, search } = useLocation()
  const [error, setError] = useState('')
  const query = pathname === '/store' ? new URLSearchParams(search).get('q') ?? '' : ''
  const quantity = cart.reduce((total, item) => total + item.quantity, 0)
  const deals = pathname === '/store' && new URLSearchParams(search).get('deals') === '1'
  return <header className="site-header">
    <div className="container main-nav">
      <Brand />
      <SearchBox key={query} initial={query} />
      <div className="header-account">
        <Link className="icon-link account-link" to={user ? '/orders' : '/login'} aria-label={user ? 'Order history' : 'Sign in'}>
          <UserRound size={20} /><span>{user ? 'My orders' : 'Sign in'}</span>
        </Link>
        {user && <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={async () => {
          setError('')
          try { await signOut() } catch (problem) { setError(errorMessage(problem)) }
        }}><LogOut size={19} /></button>}
        <Link className="icon-link nav-cart" to="/cart" aria-label={`Shopping cart, ${quantity} items`}><ShoppingCart size={21} />
          <span className="cart-count">{quantity}</span>
        </Link>
      </div>
    </div>
    <div className="nav-rail"><nav className="container" aria-label="Main navigation">
      <NavLink to="/" end><Zap size={17} /> Featured</NavLink>
      <Link to="/store" aria-current={pathname === '/store' && !deals ? 'page' : undefined}><Grid2X2 size={17} /> All games</Link>
      <Link to="/store?deals=1" aria-current={deals ? 'page' : undefined}><Tag size={17} /> Deals</Link>
    </nav></div>
    {error && <div className="container"><Notice>{error}</Notice></div>}
  </header>
}

function Layout() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return <div className="app">
    <a className="skip-link" href="#main">Skip to content</a>
    <Header />
    <main id="main">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/store" element={<Store />} />
        <Route path="/product/:slug" element={<ProductPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/login" element={<Auth key="login" />} />
        <Route path="/register" element={<Auth key="register" register />} />
        <Route path="/checkout" element={<Protected><CartPage checkout /></Protected>} />
        <Route path="/orders" element={<Protected><OrdersPage /></Protected>} />
        <Route path="/orders/:orderId" element={<Protected><OrdersPage /></Protected>} />
        <Route path="*" element={<div className="container page"><Empty title="Page not found" action={<Link className="button primary" to="/">Back to home</Link>}>That page may have moved.</Empty></div>} />
      </Routes>
    </main>
    <footer><div className="container footer-inner"><Brand /><p>Digital game marketplace demo · Simulated payments and demo keys</p>
      <Link to="/store">Browse games</Link>
    </div></footer>
  </div>
}

export default function App() {
  return <BrowserRouter><ShopProvider><Layout /></ShopProvider></BrowserRouter>
}
