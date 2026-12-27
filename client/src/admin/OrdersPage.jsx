import { useState } from 'react';
import { FileText, Pencil, Phone, Search, Trash2, Volume2, VolumeX } from 'lucide-react';
import { apiUrl } from '../api';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function OrdersPage({ orders, run, voice, setVoice }) {
  const [editingId, setEditingId] = useState('');
  const [query, setQuery] = useState('');
  const bookings = orders.filter((order) => order.status !== 'Cancelled');
  const visibleOrders = bookings.filter((order) => `${order.customer} ${order.phone}`.toLowerCase().includes(query.trim().toLowerCase()));
  const saveDetails = (id) => async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (await run(`/admin/orders/${id}`, 'PATCH', Object.fromEntries(new FormData(form)))) setEditingId('');
  };
  const remove = async (order) => {
    if (window.confirm(`Delete the order for ${order.customer}? This cannot be undone.`)) {
      await run(`/admin/orders/${order._id}`, 'DELETE');
    }
  };

  return (<section className="orders-page">
    <div className="orders-page-header">
      <div><h1>Orders</h1><p>Customer bookings are completed automatically. Review items, manage customer details, and download bills.</p></div>
      <button type="button" className="btn voice-toggle" aria-pressed={voice} onClick={() => {
        const next = !voice;
        setVoice(next);
        sessionStorage.setItem('adminVoice', next ? 'on' : 'off');
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          if (next) window.speechSynthesis.speak(new SpeechSynthesisUtterance('Voice order alerts are on.'));
        }
      }}>{voice ? <Volume2 size={17} /> : <VolumeX size={17} />}{voice ? 'Voice alerts on' : 'Voice alerts off'}</button>
    </div>

    <div className="orders-summary">
      <article><small>Customer bookings</small><b>{bookings.length}</b></article>
      <article><small>Booking sales</small><b>{money(bookings.reduce((sum, order) => sum + order.total, 0))}</b></article>
      <article><small>Free offer items</small><b>{bookings.reduce((sum, order) => sum + order.items.filter((item) => item.free).length, 0)}</b></article>
    </div>

    <div className="orders-filters">
      <label className="orders-search"><Search size={18} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by customer or phone" aria-label="Search orders by customer or phone" /></label>
    </div>

    <div className="orders-list">{visibleOrders.map((order) => <article className="order-card" key={order._id}>
      <div className="order-card-header">
        <div><h2>{order.customer}</h2><a className="order-phone" href={`tel:${order.phone}`}><Phone size={15} />{order.phone}</a></div>
      </div>

      {editingId === order._id && <form className="order-edit-form" onSubmit={saveDetails(order._id)}>
        <label>Customer name<input name="customer" defaultValue={order.customer} maxLength="60" required /></label>
        <label>Mobile number<input name="phone" type="tel" defaultValue={order.phone} pattern="[6-9][0-9]{9}" inputMode="numeric" required /></label>
        <div className="row">
          <button className="btn" type="submit">Save details</button>
          <button className="chip" type="button" onClick={() => setEditingId('')}>Cancel</button>
        </div>
      </form>}

      <ul className="order-items">{order.items.map((item, index) => <li key={`${item.name}-${index}`}>
        <span><b>{item.name}</b><small>{item.qty} × {money(item.price)}{item.free && <em className="free-offer">FREE · {item.offerName || 'Customer offer'}</em>}</small></span>
        <strong>{money(item.price * item.qty)}</strong>
      </li>)}</ul>

      <div className="order-total"><span>Total</span><b>{money(order.total)}</b></div>

      <div className="order-actions">
        <a className="btn order-bill" href={apiUrl(`/orders/${encodeURIComponent(order.orderId)}/bill`)} target="_blank" rel="noreferrer"><FileText size={16} />Bill PDF</a>
        <button type="button" className="chip" onClick={() => setEditingId(editingId === order._id ? '' : order._id)}><Pencil size={15} />Edit</button>
        <button type="button" className="chip danger-action" onClick={() => remove(order)}><Trash2 size={15} />Delete</button>
      </div>
    </article>)}</div>

    {!bookings.length && <p className="empty-state">No bookings yet. New customer bookings will appear here.</p>}
    {!!bookings.length && !visibleOrders.length && <p className="empty-state">No bookings match this search.</p>}
  </section>);
}
