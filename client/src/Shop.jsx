import { useEffect, useRef, useState } from 'react';
import { ShoppingBag, Plus, Minus, UserRound, Phone, ChevronLeft, ChevronRight, Menu as MenuIcon, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, apiUrl } from './api';
import LoadingScreen from './LoadingScreen';
const load = () => { try { return JSON.parse(localStorage.getItem('cart')) || {}; } catch { return {}; } };
const DEFAULT_SETTINGS = { logo: '', headerPhone: '6374462276', footerPhone: '9843336980', footerEmail: 'srikrishnarestaurant6980@gmail.com', footerAddress: '', sliderImages: [], mobileSliderImages: [] };
const ORDER_DATE_TIME = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

function HeroSlider({ images, mobileImages }) {
  const [active, setActive] = useState(0);
  const move = (direction) => setActive((current) => (current + images.length + direction) % images.length);
  useEffect(() => {
    setActive((current) => Math.min(current, Math.max(images.length - 1, 0)));
    if (images.length < 2) return undefined;
    const timer = setInterval(() => setActive((current) => (current + 1) % images.length), 5000);
    return () => clearInterval(timer);
  }, [images.length]);
  return (<header className={images.length ? 'hero-slider has-images' : 'hero-slider'}>
    {images[active] && <>
      <div className="hero-image-stage">
        <picture className="hero-slide-frame">
          <source media="(max-width: 900px)" srcSet={mobileImages?.[active] || images[active]} />
          <img className="hero-slide" src={images[active]} alt={`Sri Krishna Restaurant banner ${active + 1}`} />
        </picture>
        {images.length > 1 && <div className="slider-arrows">
          <button type="button" className="slider-arrow" aria-label="Previous banner" onClick={() => move(-1)}><ChevronLeft size={22} /></button>
          <button type="button" className="slider-arrow" aria-label="Next banner" onClick={() => move(1)}><ChevronRight size={22} /></button>
        </div>}
        {images.length > 1 && <div className="slider-dots" aria-label="Banner slides">
          {images.map((_, index) => <button key={index} type="button" className={index === active ? 'slider-dot active' : 'slider-dot'} aria-label={`Show banner ${index + 1}`} aria-pressed={index === active} onClick={() => setActive(index)} />)}
        </div>}
      </div>
    </>}
  </header>);
}

function Marquee({ className, label, children }) {
  return (<div className={`marquee ${className}`} role="region" aria-label={label}>
    <div className="marquee-track">
      <div className="marquee-group">{children}</div>
      <div className="marquee-group" aria-hidden="true">{children}</div>
    </div>
  </div>);
}

export default function Shop() {
  const [menu, setMenu] = useState([]);
  const [offers, setOffers] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [initialLoading, setInitialLoading] = useState(true);
  const [initialLoadError, setInitialLoadError] = useState('');
  const [cart, setCart] = useState(load), [cat, setCat] = useState('All'), [q, setQ] = useState('');
  const [error, setError] = useState(''), [order, setOrder] = useState(null), [busy, setBusy] = useState(false), [cartOpen, setCartOpen] = useState(false);
  const [restaurantWhatsAppUrls, setRestaurantWhatsAppUrls] = useState([]);
  const [restaurantWhatsAppReady, setRestaurantWhatsAppReady] = useState(false);
  const [shopMenuOpen, setShopMenuOpen] = useState(false);
  const cartDialog = useRef(null);
  const shopMenuRef = useRef(null);
  useEffect(() => () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const startedAt = Date.now();
    async function loadInitialData() {
      try {
        while (!cancelled) {
          try {
            const options = { signal: controller.signal };
            const [m, s, o] = await Promise.all([
              api('/menu', 'GET', undefined, options),
              api('/settings', 'GET', undefined, options),
              api('/offers', 'GET', undefined, options)
            ]);
            if (cancelled) return;
            setMenu(m); setSettings(s); setOffers(o);
            return;
          } catch (e) {
            if (cancelled) return;
            const status = e.status;
            const retryable = !status || status === 502 || status === 503 || status === 504;
            if (!retryable || Date.now() - startedAt >= 120000) {
              setInitialLoadError(e.message);
              return;
            }
            await new Promise((resolve) => setTimeout(resolve, 5000));
          }
        }
      } finally {
        if (!cancelled) setInitialLoading(false);
      }
    }
    loadInitialData();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);
  useEffect(() => localStorage.setItem('cart', JSON.stringify(cart)), [cart]);
  useEffect(() => {
    const dialog = cartDialog.current;
    if (cartOpen && dialog && !dialog.open) dialog.showModal();
    if (!cartOpen && dialog?.open) dialog.close();
  }, [cartOpen]);
  useEffect(() => {
    if (!shopMenuOpen) return undefined;
    const closeOnEscape = (event) => { if (event.key === 'Escape') setShopMenuOpen(false); };
    const closeOnOutsideClick = (event) => { if (!shopMenuRef.current?.contains(event.target)) setShopMenuOpen(false); };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOnOutsideClick);
    };
  }, [shopMenuOpen]);
  const change = (id, d) => {
    setOrder(null); setRestaurantWhatsAppUrls([]);
    setRestaurantWhatsAppReady(false);
    setCart((c) => { const n = Math.min(50, (c[id] || 0) + d), next = { ...c, [id]: n }; if (n < 1) delete next[id]; return next; });
  };
  const lines = menu.filter((f) => cart[f._id] && f.available);
  const total = lines.reduce((s, f) => s + f.price * cart[f._id], 0);
  const count = lines.reduce((s, f) => s + cart[f._id], 0);
  const categories = ['All', ...new Set(menu.map((f) => f.category).filter(Boolean))];
  const shown = menu.filter((f) => (cat === 'All' || f.category === cat) && f.name.toLowerCase().includes(q.toLowerCase()));
  const footerPhone = settings.footerPhone?.length === 10 ? `${settings.footerPhone.slice(0, 5)} ${settings.footerPhone.slice(5)}` : settings.footerPhone;
  const contactPhones = [...new Set([settings.headerPhone, settings.footerPhone].filter(Boolean))];
  if (initialLoading) return <LoadingScreen title="Preparing your experience" message="Waiting for server response. This may take up to 2 minutes after the server has been idle…" />;
  if (initialLoadError) return <main className="loading-error-screen"><section className="loading-card" role="alert"><h1>Couldn't load restaurant data</h1><p>{initialLoadError}</p><button className="btn" type="button" onClick={() => window.location.reload()}>Try again</button></section></main>;
  async function book(e) {
    e.preventDefault(); setBusy(true); setError(''); setRestaurantWhatsAppReady(false);
    try {
      const form = Object.fromEntries(new FormData(e.target));
      const savedOrder = await api('/orders', 'POST', { ...form, items: lines.map((f) => ({ id: f._id, qty: cart[f._id] })) });
      setRestaurantWhatsAppUrls(savedOrder.whatsappTargets.map(({ url }) => url));
      setOrder(savedOrder);
      setCart({});

      const freeItems = savedOrder.items.filter((item) => item.free);
      if ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
        const spokenOffers = freeItems.map((item) => item.name).join(', ');
        const spokenMessage = `உங்கள் ஆர்டர் சமர்ப்பிக்கப்பட்டுவிட்டது. உணவகத்துக்கு ஆர்டர் விவரங்களை அனுப்ப, வாட்ஸ்அப்பில் Send பொத்தானை அழுத்துங்கள்.${spokenOffers ? ` இன்று உங்களுக்கு இலவச சலுகையாக ${spokenOffers} கிடைத்துள்ளது.` : ''}`;
        const utterance = new SpeechSynthesisUtterance(spokenMessage);
        utterance.lang = 'ta-IN';
        const tamilVoice = window.speechSynthesis.getVoices().find((voice) => voice.lang?.toLowerCase().startsWith('ta'));
        if (tamilVoice) utterance.voice = tamilVoice;
        utterance.onend = () => setRestaurantWhatsAppReady(true);
        utterance.onerror = (speechError) => {
          console.warn('Order confirmation voice could not be played.', speechError.error);
          setRestaurantWhatsAppReady(true);
        };
        window.speechSynthesis.cancel();
        try { window.speechSynthesis.speak(utterance); }
        catch (speechError) {
          console.warn('Order confirmation voice could not be started.', speechError);
          setRestaurantWhatsAppReady(true);
        }
      } else setRestaurantWhatsAppReady(true);
    } catch (x) {
      setError(x.message);
    } finally { setBusy(false); }
  }
  function chooseCategory(category) {
    setCat(category);
    setShopMenuOpen(false);
    document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
  }
  return (<>
    <Marquee className="contact-marquee" label="Restaurant contacts and booking information">
      <span className="marquee-highlight">Fresh South Indian favourites, made to order.</span>
      {contactPhones.map((phone) => <a key={phone} href={`tel:${phone}`}>Call to book: {phone}</a>)}
      {settings.footerEmail && <a href={`mailto:${settings.footerEmail}`}>Email: {settings.footerEmail}</a>}
      <a className="marquee-book-link" href="#menu">Book online now</a>
    </Marquee>
    <nav className="site-nav"><a className="brand" href="/"><img src="/images/icon.jpeg" alt="" /><b>Sri Krishna Restaurant</b></a>
      <div className="site-menu-wrap" ref={shopMenuRef}>
        <button type="button" className="site-menu-trigger" aria-label={shopMenuOpen ? 'Close website menu' : 'Open website menu'} aria-haspopup="true" aria-expanded={shopMenuOpen} aria-controls="site-menu-panel" onClick={() => setShopMenuOpen((open) => !open)}>
          {shopMenuOpen ? <X size={19} /> : <MenuIcon size={19} />}<span>Menu</span>
        </button>
        {shopMenuOpen && <div id="site-menu-panel" className="site-menu-panel">
          <h2>Browse categories</h2>
          <div className="site-menu-categories">
            {categories.map((category) => <button type="button" key={category} className={category === cat ? 'site-menu-category active' : 'site-menu-category'} onClick={() => chooseCategory(category)}>{category === 'All' ? 'All dishes' : category}</button>)}
          </div>
          <a className="site-menu-action" aria-label={`Call ${settings.headerPhone}`} href={`tel:${settings.headerPhone}`} onClick={() => setShopMenuOpen(false)}><Phone size={17} /><span><b>Call restaurant</b><small>{settings.headerPhone}</small></span></a>
          <Link className="site-menu-action" to="/admin" onClick={() => setShopMenuOpen(false)}><UserRound size={17} /><span><b>Admin login</b><small>Restaurant dashboard</small></span></Link>
          <button type="button" className="site-menu-action" onClick={() => { setShopMenuOpen(false); setCartOpen(true); }}><ShoppingBag size={17} /><span><b>View cart</b><small>{count} items · ₹{total}</small></span></button>
        </div>}
      </div>
    </nav>
    <button type="button" className="btn cart-trigger cart-floating" aria-label={`View cart: ${count} items, total ₹${total}`} aria-haspopup="dialog" aria-expanded={cartOpen} onClick={() => setCartOpen(true)}><ShoppingBag size={18} /> {count} · ₹{total}</button>
    <HeroSlider images={settings.sliderImages || []} mobileImages={settings.mobileSliderImages || []} />
    {!!offers.length && <Marquee className="offer-marquee" label="Current special offers">
      {offers.map((offer) => <span className="offer-marquee-item" key={offer._id}>
        <b>{offer.name}</b><span>Free {offer.freeFood?.name || 'special item'}</span><span>on bookings from ₹{Number(offer.minAmount).toLocaleString('en-IN')}</span><span>for eligible customers</span>
      </span>)}
    </Marquee>}
    <main>
      {error && !cartOpen && <p role="alert" className="error">{error}</p>}
      <section id="menu">
        <input aria-label="Search food" placeholder="Search food" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips">{categories.map((c) => <button key={c} className={c === cat ? 'btn' : 'chip'} onClick={() => setCat(c)}>{c}</button>)}</div>
        <div className="grid">{shown.map((f) => <article className="food-card" key={f._id}>
          {f.image && <img src={f.image} alt={f.name} loading="lazy" />}
          <h3>{f.name}</h3><small>{f.category}</small><p>{f.description}</p>
          <div className="row"><b>₹{f.price}</b>
            {!f.available ? <button className="btn" disabled>Unavailable</button> : !cart[f._id] ? <button className="btn" onClick={() => change(f._id, 1)}>Add to cart</button> :
              <span className="qty"><button className="chip" aria-label="Remove one" onClick={() => change(f._id, -1)}><Minus size={14} /></button> {cart[f._id]} <button className="chip" aria-label="Add one" onClick={() => change(f._id, 1)}><Plus size={14} /></button></span>}
          </div></article>)}</div>
        {!shown.length && <p>No dishes to show.</p>}
      </section>
    </main>
    <footer><div className="footer-brand"><img src="/images/icon.jpeg" alt="" /><span className="footer-brand-name"><b>Sri Krishna Restaurant</b></span></div><p>Veg &amp; Non-Veg | Authentic South Indian Cuisine</p>
      <div className="footer-contact">{settings.footerPhone && <a href={`tel:${settings.footerPhone}`}>☎ {footerPhone}</a>}
        {settings.footerEmail && <a href={`mailto:${settings.footerEmail}`}>{settings.footerEmail}</a>}
        {settings.footerAddress && <span>{settings.footerAddress}</span>}</div>
      <small>© {new Date().getFullYear()} Sri Krishna Restaurant. All rights reserved.</small></footer>
    <dialog ref={cartDialog} className="cart-dialog" aria-labelledby="cart-title" onCancel={() => setCartOpen(false)} onClose={() => setCartOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}>
      <div className="cart-dialog-content">
        <div className="cart-dialog-header"><h2 id="cart-title">Your order</h2><button type="button" className="chip" aria-label="Close cart" onClick={() => setCartOpen(false)}>×</button></div>
        {error && <p role="alert" className="error">{error}</p>}
        {order && <div className="order-confirmation"><p><b>Order submitted.</b> Please wait while your food is prepared. Pay ₹{order.total} in cash.</p>
          <p>Order #{order.dailyNumber} · {ORDER_DATE_TIME.format(new Date(order.createdAt))} · {order.orderId}</p>
          <p className="share-note">Your order is ready to send to the restaurant on WhatsApp.</p>
          {!!restaurantWhatsAppUrls.length && (restaurantWhatsAppReady
            ? restaurantWhatsAppUrls.map((url) => <a className="btn" href={url} target="_blank" rel="noreferrer" key={url}>Send order to restaurant on WhatsApp</a>)
            : <button type="button" className="btn" disabled aria-busy="true"><span className="loading-spinner loading-spinner-inline" aria-hidden="true" />Speaking order confirmation…</button>)}
          {order.items.filter((item) => item.free).map((item) => <p key={item.name}><b>Today's offer:</b> {item.name} is free{item.offerName ? ` with ${item.offerName}` : ''}.</p>)}
        </div>}
        {!lines.length ? !order && <p>Your cart is empty. Add a dish from the menu.</p> : <>
          <div className="cart-item-list">{lines.map((food) => <article className="cart-item" key={food._id}>
            {food.image ? <img src={food.image} alt={food.name} /> : <div className="cart-item-placeholder" aria-hidden="true">🍽</div>}
            <div className="cart-item-details"><b>{food.name}</b><small>₹{food.price} each · ₹{food.price * cart[food._id]} total</small></div>
            <div className="cart-quantity">
              <button type="button" className="chip" aria-label={`Remove one ${food.name}`} onClick={() => change(food._id, -1)}><Minus size={15} /></button>
              <span>{cart[food._id]}</span>
              <button type="button" className="chip" aria-label={`Add one ${food.name}`} onClick={() => change(food._id, 1)}><Plus size={15} /></button>
            </div>
          </article>)}</div>
          <form className="cart-checkout" onSubmit={book}>
            <h3>Total ₹{total}</h3><small>One eligible free offer is applied when you book.</small>
            <input name="customer" placeholder="Your name" autoComplete="name" required maxLength="60" />
            <input name="phone" placeholder="Mobile number" type="tel" autoComplete="tel" required pattern="[6-9][0-9]{9}" inputMode="numeric" />
            <input name="table" placeholder="Table number (optional)" />
            <input name="address" placeholder="Delivery address (optional)" />
            <button className="btn" disabled={busy} aria-busy={busy}>{busy && <span className="loading-spinner loading-spinner-inline" aria-hidden="true" />}{busy ? 'Booking…' : 'Book order'}</button>
            <button type="button" className="chip" onClick={() => setCart({})}>Clear cart</button>
          </form>
        </>}
      </div>
    </dialog>
  </>);
}
