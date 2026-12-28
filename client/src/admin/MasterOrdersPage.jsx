import { Volume2, VolumeX } from 'lucide-react';

const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const dateTime = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
const dayDate = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export default function MasterOrdersPage({ title, orders, voice, setVoice }) {
  const grouped = orders.reduce((days, order) => {
    const dayKey = order.dayKey || new Date(order.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const group = days.get(dayKey) || [];
    group.push(order);
    days.set(dayKey, group);
    return days;
  }, new Map());
  return (<section className="orders-page">
    <div className="orders-page-header">
      <div><h1>{title} orders</h1><p>Only orders containing your assigned food items appear here.</p></div>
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
    {[...grouped].map(([dayKey, dayOrders]) => <section className="order-day-group" key={dayKey}>
      <h2>{dayDate.format(new Date(`${dayKey}T12:00:00+05:30`))}<small>{dayOrders.length} orders</small></h2>
      <div className="orders-list">{dayOrders.map((order) => <article className="order-card" key={order._id}>
        <div className="order-card-header">
          <div><h3>{order.customer}</h3><small>Order #{order.dailyNumber || '—'} · {order.orderId}</small><small>{dateTime.format(new Date(order.createdAt))}{order.table ? ` · Table ${order.table}` : ''}</small></div>
        </div>
        <ul className="order-items">{order.items.map((item, index) => <li key={`${item.name}-${index}`}>
          <span><b>{item.name}</b><small>{item.qty} × {money(item.price)}{item.free && <em className="free-offer">FREE · {item.offerName || 'Customer offer'}</em>}</small></span>
          <strong>{money(item.price * item.qty)}</strong>
        </li>)}</ul>
        <div className="order-total"><span>Total</span><b>{money(order.total)}</b></div>
      </article>)}</div>
    </section>)}
    {!orders.length && <p className="empty-state">No orders for your assigned food items yet.</p>}
  </section>);
}
