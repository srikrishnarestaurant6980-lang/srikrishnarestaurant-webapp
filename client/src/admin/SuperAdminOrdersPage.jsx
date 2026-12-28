import { useEffect, useState } from 'react';
import { api } from '../api';

const dateTime = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
const dayDate = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function todayKey() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function addDays(dayKey, amount) {
  const date = new Date(`${dayKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function weekRange(offset = 0) {
  const today = todayKey();
  const date = new Date(`${today}T00:00:00Z`);
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  const start = addDays(today, -mondayOffset + offset * 7);
  return { start, end: addDays(start, 6) };
}

export default function SuperAdminOrdersPage({ orders, setOrders }) {
  const initialDay = todayKey();
  const [start, setStart] = useState(initialDay);
  const [end, setEnd] = useState(initialDay);
  const [loadedRange, setLoadedRange] = useState({ start: '', end: '' });
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadOrders = async (rangeStart = start, rangeEnd = end) => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const query = new URLSearchParams({ start: rangeStart, end: rangeEnd });
      setOrders(await api(`/admin/orders?${query}`));
      setLoadedRange({ start: rangeStart, end: rangeEnd });
      setStart(rangeStart);
      setEnd(rangeEnd);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadOrders(initialDay, initialDay); }, []);

  const removeOne = async (order) => {
    if (!window.confirm(`Permanently delete order #${order.dailyNumber || ''} from ${dateTime.format(new Date(order.createdAt))}?`)) return;
    setDeleting(true);
    setError('');
    try {
      await api(`/admin/orders/${order._id}`, 'DELETE');
      setOrders((current) => current.filter((item) => item._id !== order._id));
      setNotice('Order deleted.');
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setDeleting(false);
    }
  };

  const removeRange = async () => {
    if (loadedRange.start !== start || loadedRange.end !== end || !visibleOrders.length) return;
    const query = new URLSearchParams({ start, end });
    if (!window.confirm(`Permanently delete all ${visibleOrders.length} orders from ${start} through ${end}? This cannot be undone.`)) return;
    setDeleting(true);
    setError('');
    try {
      const result = await api(`/admin/orders?${query}`, 'DELETE');
      setOrders([]);
      setNotice(`${result.deleted} orders deleted from the selected dates.`);
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setDeleting(false);
    }
  };

  const rangeMatches = loadedRange.start === start && loadedRange.end === end;
  const visibleOrders = rangeMatches ? orders.filter((order) => {
    const dayKey = order.dayKey || new Date(order.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    return dayKey >= loadedRange.start && dayKey <= loadedRange.end;
  }) : [];
  const groups = visibleOrders.reduce((days, order) => {
    const dayKey = order.dayKey || new Date(order.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const group = days.get(dayKey) || [];
    group.push(order);
    days.set(dayKey, group);
    return days;
  }, new Map());
  const sales = visibleOrders.filter((order) => order.status !== 'Cancelled').reduce((sum, order) => sum + Number(order.total || 0), 0);

  return <section className="orders-page super-admin-orders-page">
    <div className="orders-page-header">
      <div><h1>Orders</h1><p>Orders are numbered from 1 each India calendar day. Review dates and times, then remove individual orders or a selected date range.</p></div>
    </div>
    <div className="order-range-presets" aria-label="Quick date ranges">
      <button className="chip" type="button" onClick={() => loadOrders(initialDay, initialDay)}>Today</button>
      <button className="chip" type="button" onClick={() => { const day = addDays(todayKey(), -1); loadOrders(day, day); }}>Yesterday</button>
      <button className="chip" type="button" onClick={() => { const range = weekRange(); loadOrders(range.start, range.end); }}>This week</button>
      <button className="chip" type="button" onClick={() => { const range = weekRange(-1); loadOrders(range.start, range.end); }}>Last week</button>
    </div>
    <div className="order-range-form">
      <label>From<input type="date" value={start} onChange={(event) => setStart(event.target.value)} /></label>
      <label>To<input type="date" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
      <button type="button" className="btn" disabled={loading || !start || !end || start > end} onClick={() => loadOrders()}>View orders</button>
      <button type="button" className="chip danger-action" disabled={deleting || loading || !rangeMatches || !visibleOrders.length} onClick={removeRange}>Delete orders in selected dates</button>
    </div>
    <div className="orders-summary">
      <article><small>Orders in range</small><b>{rangeMatches ? visibleOrders.length : '—'}</b></article>
      <article><small>Sales excluding cancelled</small><b>{rangeMatches ? money(sales) : '—'}</b></article>
      <article><small>Date range</small><b className="order-range-summary">{loadedRange.start ? `${loadedRange.start} – ${loadedRange.end}` : '—'}</b></article>
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status" className="order-delete-notice">{notice}</p>}
    {loading && <p className="empty-state">Loading orders…</p>}
    {!loading && [...groups].map(([dayKey, dayOrders]) => <section className="order-day-group" key={dayKey}>
      <h2>{dayDate.format(new Date(`${dayKey}T12:00:00+05:30`))}<small>{dayOrders.length} orders</small></h2>
      <div className="orders-list">{dayOrders.map((order) => <article className="order-card" key={order._id}>
        <div className="order-card-header">
          <div><h3>{order.customer}</h3><small>Order #{order.dailyNumber || '—'} · {order.orderId}</small><small>{dateTime.format(new Date(order.createdAt))}{order.table ? ` · Table ${order.table}` : ''}</small>
            {order.phone && <small>Phone: {order.phone}</small>}{order.address && <small>{order.address}</small>}</div>
          <button type="button" className="chip danger-action" disabled={deleting} onClick={() => removeOne(order)}>Delete</button>
        </div>
        <ul className="order-items">{order.items.map((item, index) => <li key={`${item.name}-${index}`}>
          <span><b>{item.name}</b><small>{item.qty} × {money(item.price)}{item.free && <em className="free-offer">FREE · {item.offerName || 'Customer offer'}</em>}</small></span>
          <strong>{money(item.price * item.qty)}</strong>
        </li>)}</ul>
        <div className="order-total"><span>{order.status || 'Completed'}</span><b>{money(order.total)}</b></div>
      </article>)}</div>
    </section>)}
    {!loading && rangeMatches && !visibleOrders.length && <p className="empty-state">No orders on these dates.</p>}
  </section>;
}
