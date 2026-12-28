import { useCallback, useEffect, useRef, useState } from 'react';
import { Home, Menu as MenuIcon, X, LogOut } from 'lucide-react';
import { io } from 'socket.io-client';
import { Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { API_BASE_URL, api } from './api';
import { uploadImage } from './cloudinary';
import LoadingScreen from './LoadingScreen';
import MasterOrdersPage from './admin/MasterOrdersPage';
import SuperAdminOrdersPage from './admin/SuperAdminOrdersPage';
import ReportsPage from './admin/ReportsPage';
import FoodsPage from './admin/FoodsPage';
import OffersPage from './admin/OffersPage';
import SettingsPage from './admin/SettingsPage';
const SUPER_ADMIN_PAGES = ['overview', 'orders', 'foods', 'offers', 'settings'];
const MASTER_TITLES = { rice_master: 'Rice Master', juice_master: 'Juice Master' };

export default function Admin() {
  const [token, setToken] = useState(sessionStorage.getItem('token'));
  const [orders, setOrders] = useState([]), [menu, setMenu] = useState([]), [offers, setOffers] = useState([]);
  const [summary, setSummary] = useState({ orders: 0, total: 0 });
  const [settings, setSettings] = useState({ logo: '', headerPhone: '6374462276', footerPhone: '9843336980', footerEmail: 'srikrishnarestaurant6980@gmail.com', footerAddress: '', sliderImages: [], mobileSliderImages: [] });
  const [initialLoading, setInitialLoading] = useState(true);
  const [voice, setVoice] = useState(() => sessionStorage.getItem('adminVoice') !== 'off');
  const [latestOrder, setLatestOrder] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState(''), [uploading, setUploading] = useState(false);
  const [loginPending, setLoginPending] = useState(false);
  const [adminRole, setAdminRole] = useState(() => {
    const savedRole = sessionStorage.getItem('adminRole');
    if (savedRole === 'admin') {
      sessionStorage.setItem('adminRole', 'super_admin');
      return 'super_admin';
    }
    return savedRole || (sessionStorage.getItem('token') ? 'super_admin' : '');
  });
  const location = useLocation(), navigate = useNavigate();
  const page = location.pathname.slice('/admin/'.length).split('/')[0];
  const voiceRef = useRef(voice); voiceRef.current = voice;
  const seenOrdersRef = useRef(new Set());
  const adminMenuRef = useRef(null);
  const refresh = useCallback(async () => {
    try {
      setError('');
      if (adminRole === 'super_admin') {
        if (page === 'overview') setSummary(await api('/admin/reports'));
        if (page === 'foods') setMenu(await api('/admin/foods'));
        if (page === 'offers') {
          const [foods, currentOffers] = await Promise.all([api('/menu'), api('/admin/offers')]);
          setMenu(foods); setOffers(currentOffers);
        }
        if (page === 'settings') setSettings(await api('/settings'));
      } else if (MASTER_TITLES[adminRole] && page === 'orders') {
        setOrders(await api('/admin/orders'));
      }
    } catch (e) { setError(e.message); }
    finally { setInitialLoading(false); }
  }, [adminRole, page]);
  const run = async (...args) => { try { setError(''); await api(...args); await refresh(); return true; } catch (e) { setError(e.message); return false; } };
  const upload = async (file) => {
    setError('');
    setUploading(true);
    try { return await uploadImage(file); }
    catch (e) { setError(e.message); return ''; }
    finally { setUploading(false); }
  };
  const logout = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    sessionStorage.removeItem('token'); sessionStorage.removeItem('adminRole'); setToken(null); setAdminRole(''); navigate('/admin', { replace: true });
  };
  useEffect(() => {
    if (!token) return;
    refresh();
  }, [token, refresh]);
  useEffect(() => () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);
  useEffect(() => {
    if (!token) return;
    const socket = io(API_BASE_URL || undefined, { auth: { token } });
    if (adminRole === 'super_admin') {
      socket.on('summary-change', () => {
        if (page === 'overview') refresh();
      });
      socket.on('admin-order', (order) => {
        setOrders((list) => [order, ...list.filter((item) => item._id !== order._id)]);
        setLatestOrder(order);
      });
      socket.on('admin-orders-removed', ({ ids }) => {
        const removed = new Set(ids || []);
        setOrders((list) => list.filter((order) => !removed.has(String(order._id))));
      });
      return () => socket.disconnect();
    }
    socket.on('order', (o) => {
      if (seenOrdersRef.current.has(o._id)) return;
      seenOrdersRef.current.add(o._id);
      setOrders((list) => [o, ...list.filter((x) => x._id !== o._id)]);
      setLatestOrder(o);
      const items = o.items.map((item) => `${item.name}, quantity ${item.qty}`).join('. ');
      if (voiceRef.current && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
        const announcement = new SpeechSynthesisUtterance(`New order received. Name ${o.customer}. ${o.table ? `Table number ${o.table}. ` : ''}Items. ${items}. Total price ${o.total} rupees.`);
        announcement.lang = 'en-IN';
        announcement.onerror = (speechError) => console.warn('Admin order announcement voice failed.', speechError.error);
        try { window.speechSynthesis.speak(announcement); }
        catch (speechError) { console.warn('Admin order announcement voice could not start.', speechError); }
      }
    });
    return () => socket.disconnect();
  }, [adminRole, page, refresh, token]);
  useEffect(() => {
    if (!latestOrder) return undefined;
    const timer = setTimeout(() => setLatestOrder(null), 9000);
    return () => clearTimeout(timer);
  }, [latestOrder]);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const closeOnEscape = (event) => { if (event.key === 'Escape') setMenuOpen(false); };
    const closeOnOutsideClick = (event) => { if (!adminMenuRef.current?.contains(event.target)) setMenuOpen(false); };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOnOutsideClick);
    };
  }, [menuOpen]);
  async function login(e) {
    e.preventDefault();
    if (loginPending) return;
    setLoginPending(true);
    try {
      const { token, role } = await api('/admin/login', 'POST', Object.fromEntries(new FormData(e.target)));
      sessionStorage.setItem('token', token); sessionStorage.setItem('adminRole', role); setAdminRole(role); setError(''); setToken(token);
      setVoice(true); voiceRef.current = true; sessionStorage.setItem('adminVoice', 'on');
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(new SpeechSynthesisUtterance('Admin logged in. Voice order alerts are on.'));
      }
      navigate(role === 'super_admin' ? '/admin/overview' : '/admin/orders', { replace: true });
    }
    catch (x) { setError(x.message); }
    finally { setLoginPending(false); }
  }
  const create = (path) => async (e) => { e.preventDefault(); const form = e.currentTarget; if (await run(path, 'POST', Object.fromEntries(new FormData(form)))) form.reset(); };
  if (!token) return <main className="login-screen"><form className="panel login-panel" onSubmit={login} aria-busy={loginPending}><h2>Admin login</h2>{error && <p className="error">{error}</p>}<input name="user" type="text" autoComplete="username" spellCheck={false} placeholder="Email or ID" aria-label="Admin email or ID" required /><input name="password" type="password" autoComplete="current-password" placeholder="Password" required /><button className="btn" disabled={loginPending} aria-busy={loginPending}>{loginPending && <span className="loading-spinner loading-spinner-inline" aria-hidden="true" />}{loginPending ? 'Logging in…' : 'Log in'}</button></form></main>;
  const allowedPages = adminRole === 'super_admin' ? SUPER_ADMIN_PAGES : MASTER_TITLES[adminRole] ? ['orders'] : [];
  const homePage = adminRole === 'super_admin' ? 'overview' : 'orders';
  if (!allowedPages.includes(page)) return <Navigate to={`/admin/${homePage}`} replace />;
  if (initialLoading) return <LoadingScreen title="Opening dashboard" message="Fetching your restaurant data…" />;
  const content = {
    overview: <ReportsPage reports={summary} />,
    orders: adminRole === 'super_admin'
      ? <SuperAdminOrdersPage orders={orders} setOrders={setOrders} />
      : <MasterOrdersPage title={MASTER_TITLES[adminRole]} orders={orders} voice={voice} setVoice={setVoice} />,
    foods: <FoodsPage menu={menu} run={run} upload={upload} uploading={uploading} />,
    offers: <OffersPage offers={offers} menu={menu} create={create} run={run} />,
    settings: <SettingsPage settings={settings} setSettings={setSettings} run={run} upload={upload} uploading={uploading} />
  }[page];
  return (<>
    <header className="admin-topbar"><NavLink className="admin-brand" to={`/admin/${homePage}`} onClick={() => setMenuOpen(false)}>
      <img src="/images/icon.jpeg" alt="" />
      <span className="admin-brand-name">Sri Krishna Restaurant<small>{adminRole === 'super_admin' ? 'Super Admin' : MASTER_TITLES[adminRole]}</small></span>
    </NavLink>
      <div className="admin-menu-wrap" ref={adminMenuRef}>
        <button type="button" className="admin-menu-trigger" aria-label={menuOpen ? 'Close admin menu' : 'Open admin menu'} aria-expanded={menuOpen} aria-controls="admin-menu-panel" onClick={() => setMenuOpen((open) => !open)}>
          {menuOpen ? <X size={19} /> : <MenuIcon size={19} />}<span>Menu</span>
        </button>
        {menuOpen && <nav id="admin-menu-panel" className="admin-menu-panel" aria-label="Admin navigation">
          {adminRole === 'super_admin' ? <>
            <NavLink className="admin-menu-link" to="/admin/overview" onClick={() => setMenuOpen(false)}>Reports &amp; analytics</NavLink>
            <NavLink className="admin-menu-link" to="/admin/orders" onClick={() => setMenuOpen(false)}>Orders</NavLink>
            <NavLink className="admin-menu-link" to="/admin/foods" onClick={() => setMenuOpen(false)}>Foods</NavLink>
            <NavLink className="admin-menu-link" to="/admin/offers" onClick={() => setMenuOpen(false)}>Offers</NavLink>
            <NavLink className="admin-menu-link" to="/admin/settings" onClick={() => setMenuOpen(false)}>Storefront settings</NavLink>
          </> : <NavLink className="admin-menu-link" to="/admin/orders" onClick={() => setMenuOpen(false)}>Orders</NavLink>}
          <NavLink className="admin-menu-link admin-menu-home" to="/" onClick={() => setMenuOpen(false)}><Home size={17} />Home</NavLink>
          <button type="button" className="admin-menu-link admin-menu-logout" onClick={logout}><LogOut size={17} />Log out</button>
        </nav>}
      </div>
    </header>
    {latestOrder && <button type="button" className="order-alert" aria-live="polite" onClick={() => { setLatestOrder(null); navigate('/admin/orders'); }}>
      <span className="order-alert-dot" aria-hidden="true" />
      <span><b>New order received</b><small>{latestOrder.customer} · ₹{latestOrder.total}{latestOrder.items.some((item) => item.free) ? ' · Offer applied' : ''}</small></span>
      <span className="order-alert-close" aria-hidden="true">×</span>
    </button>}
    <main className="admin-content">{error && <p role="alert" className="error">{error}</p>}{content}</main>
  </>);
}
