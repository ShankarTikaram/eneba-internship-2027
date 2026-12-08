import { AlertCircle, ArrowRight, Gamepad2, Globe2, LayoutGrid, Search, ShieldCheck, ShoppingCart, Tag, Zap } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { money, useResource, type Banner, type Filters, type Product, type ProductDetail, type Shelf } from './api'
import { useShop } from './useShop'

export function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="notice" role="alert"><AlertCircle size={20} /><span>{children}</span>{action}</div>
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="empty"><Gamepad2 size={38} /><h2>{title}</h2><p>{children}</p>{action}</div>
}

export function Skeleton({ type = 'grid' }: { type?: 'grid' | 'hero' | 'panel' }) {
  return <div className={type === 'grid' ? 'product-grid' : ''} aria-busy="true" aria-label="Loading">
    {Array.from({ length: type === 'grid' ? 5 : 1 }, (_, index) =>
      <div className={`skeleton skeleton-${type}`} key={index} />)}
  </div>
}

export function Cover({ src, name, decorative = false }: { src?: string; name: string; decorative?: boolean }) {
  const [failedSrc, setFailedSrc] = useState('')
  return <div className="cover" aria-hidden={decorative || undefined}>
    {src && failedSrc !== src
      ? <img src={src} alt={decorative ? '' : name} loading="lazy" onError={() => setFailedSrc(src)} />
      : <div className="cover-fallback"><Gamepad2 /><span>{name}</span></div>}
  </div>
}

function ProductCard({ product }: { product: Product }) {
  const discount = product.price === null ? 0 : Math.round((1 - product.price / product.list_price) * 100)
  return <Link className="product-card" to={`/product/${product.slug}`}>
    <div className="card-image"><Cover src={product.cover} name={product.name} decorative />
      <span className="platform-chip"><Gamepad2 size={12} />{product.platform}</span>
    </div>
    <div className="card-body">
      <h3>{product.name}</h3>
      <span className="card-region"><Globe2 size={13} />{product.region}</span>
      <div className="card-price">
        {product.price === null ? <span>Sold out</span> : <>
          <div className="price-meta">{discount > 0 && <><del>{money(product.list_price)}</del><span className="discount">-{discount}%</span></>}</div>
          <div><small>From</small> <strong>{money(product.price)}</strong></div>
        </>}
      </div>
    </div>
  </Link>
}

function ProductGrid({ products }: { products: Product[] }) {
  return <div className="product-grid">{products.map(product => <ProductCard key={product.id} product={product} />)}</div>
}

function HomeShelf({ endpoint, href, deals = false }: { endpoint: string; href: string; deals?: boolean }) {
  const shelf = useResource<Shelf>(endpoint)
  return <section className="shelf">
    {shelf.loading && <Skeleton />}
    {shelf.error && <Notice action={<button onClick={shelf.retry}>Retry</button>}>{shelf.error}</Notice>}
    {shelf.data && <>
      <div className="section-head">
        <div><h2>{deals ? <Tag /> : <Zap />} {shelf.data.title}</h2><p>{shelf.data.subtitle}</p></div>
        <Link className="button secondary compact" to={href}>View all <ArrowRight size={16} /></Link>
      </div>
      {shelf.data.products.length ? <ProductGrid products={shelf.data.products} /> :
        <Empty title="Nothing here yet">Check the full store for available games.</Empty>}
    </>}
  </section>
}

export function Home() {
  const banner = useResource<Banner>('/home/banner')
  const benefits = useResource<{ icon: keyof typeof benefitIcons; label: string }[]>('/home/benefits')
  return <div className="container home">
    {banner.loading && <Skeleton type="hero" />}
    {banner.error && <Notice action={<button onClick={banner.retry}>Retry</button>}>{banner.error}</Notice>}
    {banner.data && <section className="hero">
      <img className="hero-art" src={banner.data.image} alt="" fetchPriority="high" onError={event => { event.currentTarget.hidden = true }} />
      <div className="hero-shade" />
      <div className="hero-content">
        <span className="eyebrow"><Zap size={14} /> FEATURED GAME</span>
        <h1>{banner.data.title}</h1>
        <p>{banner.data.subtitle}</p>
        <Link className="button primary" to={banner.data.href}>{banner.data.cta} <ArrowRight size={18} /></Link>
      </div>
    </section>}
    {benefits.data && <div className="benefits">
      {benefits.data.map(benefit => {
        const Icon = benefitIcons[benefit.icon]
        return <span key={benefit.icon}>{Icon && <Icon />}<b>{benefit.label}</b></span>
      })}
    </div>}
    {benefits.error && <Notice action={<button onClick={benefits.retry}>Retry</button>}>{benefits.error}</Notice>}
    <HomeShelf endpoint="/home/best-sellers" href="/store" />
    <HomeShelf endpoint="/home/deals" href="/store?deals=1" deals />
  </div>
}

const benefitIcons = { delivery: Zap, payment: ShieldCheck, platforms: Globe2 }

export function Store() {
  const [params, setParams] = useSearchParams()
  const filters = useResource<Filters>('/filters')
  const request = new URLSearchParams(params)
  for (const bound of ['min', 'max']) {
    const value = request.get(bound)
    if (value) request.set(bound, String(Math.round(Number(value) * 100)))
  }
  const products = useResource<Product[]>(`/products?${request}`)
  const search = params.get('q') ?? ''
  const deals = params.get('deals') === '1'
  function filter(name: string, value: string) {
    const update = new URLSearchParams(params)
    if (value) update.set(name, value)
    else update.delete(name)
    setParams(update, { replace: true })
  }
  return <div className="container page">
    <p className="breadcrumbs"><Link to="/">Home</Link> / Store</p>
    <div className="page-heading"><span className="section-icon">{search ? <Search /> : <LayoutGrid />}</span>
      <div><h1>{search ? 'Search results' : deals ? 'Game deals' : 'Explore the store'}</h1>
      <p>{search ? `Showing matches for “${search}”` : 'Find your next game and compare offers from different sellers.'}</p></div>
    </div>
    <div className="store-layout">
      <aside className="panel filters" aria-label="Catalog filters">
        <div className="filter-heading"><h2>Filters</h2><button className="text-button" onClick={() => setParams(search ? { q: search } : {})}>Clear</button></div>
        {filters.error && <Notice action={<button onClick={filters.retry}>Retry</button>}>{filters.error}</Notice>}
        <label>Platform<select value={params.get('platform') ?? ''} onChange={event => filter('platform', event.target.value)}>
          <option value="">All platforms</option>{filters.data?.platforms.map(option => <option key={option}>{option}</option>)}
        </select></label>
        <label>Region<select value={params.get('region') ?? ''} onChange={event => filter('region', event.target.value)}>
          <option value="">All regions</option>{filters.data?.regions.map(option => <option key={option}>{option}</option>)}
        </select></label>
        <div className="price-range">
          <label>Min. (€)<input type="number" min="0" max="100000" step="0.01" value={params.get('min') ?? ''} onChange={event => filter('min', event.target.value)} placeholder="0" /></label>
          <label>Max. (€)<input type="number" min="0" max="100000" step="0.01" value={params.get('max') ?? ''} onChange={event => filter('max', event.target.value)} placeholder="60" /></label>
        </div>
        <label className="checkbox"><input type="checkbox" checked={deals} onChange={event => filter('deals', event.target.checked ? '1' : '')} /> Deals only</label>
      </aside>
      <section className="store-results" aria-label="Products">
        <div className="results-bar"><span aria-live="polite">{products.data ? `${products.data.length} games` : products.loading ? 'Looking for games…' : 'Catalog'}</span>
          <label>Sort by <select value={params.get('sort') ?? ''} onChange={event => filter('sort', event.target.value)}>
            <option value="">Relevance</option><option value="price-asc">Price low to high</option><option value="price-desc">Price high to low</option>
          </select></label>
        </div>
        {products.loading && <Skeleton />}
        {products.error && <Notice action={<button onClick={products.retry}>Retry</button>}>{products.error}</Notice>}
        {products.data && (products.data.length ? <ProductGrid products={products.data} /> :
          <Empty title="No games found" action={<Link className="button secondary" to="/store">Browse all games</Link>}>
            Try a different search or adjust your filters.
          </Empty>)}
      </section>
    </div>
  </div>
}

export function ProductPage() {
  const { slug = '' } = useParams()
  const resource = useResource<ProductDetail>(`/products/${encodeURIComponent(slug)}`)
  const { cart, updateCart } = useShop()
  const [notice, setNotice] = useState({ slug: '', message: '' })
  const product = resource.data
  return <div className="container page">
    <p className="breadcrumbs"><Link to="/">Home</Link> / <Link to="/store">Store</Link>{product && ` / ${product.name}`}</p>
    {resource.loading && <Skeleton type="panel" />}
    {resource.error && <Notice action={<Link to="/store">Browse games</Link>}>{resource.error}</Notice>}
    {product && <>
      <section className="product-intro panel">
        <Cover src={product.cover} name={product.name} />
        <div><span className="eyebrow">{product.genre} · DIGITAL GAME</span><h1>{product.name}</h1>
          <p>{product.description}</p>
          <div className="product-tags"><span><Gamepad2 />{product.platform}</span><span><Globe2 />{product.region}</span><span><Zap />Digital key</span></div>
          <a className="button primary" href="#offers">Compare seller offers</a>
        </div>
      </section>
      <section id="offers" className="shelf"><div className="section-head"><div><h2>Seller offers</h2><p>Choose the offer you want to add to your cart.</p></div>
        <span>{product.offers.filter(offer => offer.stock > 0).length} available</span></div>
        {notice.slug === slug && <div className="success-inline" role="status">{notice.message} <Link to="/cart">View cart <ArrowRight size={16} /></Link></div>}
        <div className="offer-list">
          {product.offers.map(offer => {
            const quantity = cart.find(item => item.offerId === offer.id)?.quantity ?? 0
            const atLimit = quantity >= Math.min(offer.stock, 5)
            const cartFull = quantity === 0 && cart.length >= 25
            return <div className="panel offer" key={offer.id}>
              <span className="seller-icon"><ShieldCheck /></span>
              <div><strong>{offer.seller}</strong><small>{offer.rating}% positive feedback</small></div>
              <span className="stock">{offer.stock ? `${offer.stock} in stock` : 'Sold out'}</span>
              <strong className="offer-price">{money(offer.price)}</strong>
              <button className="button primary compact" type="button" disabled={atLimit || cartFull} onClick={() => {
                updateCart(offer.id, quantity + 1)
                setNotice({ slug, message: `Added ${product.name} from ${offer.seller}.` })
              }}><ShoppingCart size={17} />{offer.stock === 0 ? 'Sold out' : cartFull ? 'Cart full' : atLimit ? 'Limit reached' : 'Add to cart'}</button>
            </div>
          })}
        </div>
      </section>
    </>}
  </div>
}
