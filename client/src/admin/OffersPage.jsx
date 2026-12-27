import { useState } from 'react';

export default function OffersPage({ offers, menu, create, run }) {
  const [editingId, setEditingId] = useState('');
  const save = (id) => async (event) => {
    event.preventDefault();
    if (await run(`/admin/offers/${id}`, 'PATCH', Object.fromEntries(new FormData(event.currentTarget)))) setEditingId('');
  };
  return (<>
    <h1>Offers</h1>
    <h2>Add offer</h2>
    <form className="panel" onSubmit={create('/admin/offers')}>
      <input name="name" placeholder="Offer name" required />
      <select name="freeFood" required aria-label="Free item">{menu.map((food) => <option key={food._id} value={food._id}>{food.name}</option>)}</select>
      <input name="requiredOrders" type="number" min="1" placeholder="Qualifying bookings needed" required />
      <input name="minAmount" type="number" min="0" placeholder="Minimum order ₹" required />
      <label>Valid until<input name="validUntil" type="date" required /></label>
      <button className="btn">Create offer</button>
    </form>
    <p className="offer-rule-note">A customer can redeem one eligible offer per India calendar day until it expires. Their booking must meet the minimum amount and qualifying-booking requirement. Cancelled bookings do not count.</p>
    <h2>Manage offers</h2>
    <div className="grid">{offers.map((offer) => <article key={offer._id}>
      {editingId === offer._id ? <form onSubmit={save(offer._id)}>
        <input name="name" defaultValue={offer.name} required placeholder="Offer name" />
        <select name="freeFood" defaultValue={offer.freeFood?._id || offer.freeFood} required aria-label="Free item">
          {menu.map((food) => <option key={food._id} value={food._id}>{food.name}</option>)}
        </select>
        <input name="requiredOrders" type="number" min="1" defaultValue={offer.requiredOrders} required placeholder="Qualifying bookings needed" />
        <input name="minAmount" type="number" min="0" defaultValue={offer.minAmount} required placeholder="Minimum order ₹" />
        <label>Valid until<input name="validUntil" type="date" defaultValue={String(offer.validUntil).slice(0, 10)} required /></label>
        <button className="btn">Save changes</button>
        <button type="button" className="chip" onClick={() => setEditingId('')}>Cancel</button>
      </form> : <>
        <h3>{offer.name}</h3>
        <p>Free item: {offer.freeFood?.name || menu.find((food) => food._id === offer.freeFood)?.name}</p>
        <small>{offer.requiredOrders} qualifying bookings · minimum ₹{offer.minAmount}</small>
        <div className="row">
          <button className="chip" onClick={() => setEditingId(offer._id)}>Edit</button>
          <button className="chip" onClick={() => confirm(`Delete ${offer.name}?`) && run(`/admin/offers/${offer._id}`, 'DELETE')}>Delete</button>
        </div>
      </>}
    </article>)}</div>
    {!offers.length && <p>No offers yet.</p>}
  </>);
}
