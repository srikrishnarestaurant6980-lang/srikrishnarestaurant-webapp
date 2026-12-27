import { useState } from 'react';

export default function FoodsPage({ menu, create, run, upload, uploading }) {
  const [editingId, setEditingId] = useState('');
  const handleUpload = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const url = await upload(file);
    if (url) input.form.elements.namedItem('image').value = url;
    input.value = '';
  };
  const save = (id) => async (event) => {
    event.preventDefault();
    if (await run(`/admin/foods/${id}`, 'PATCH', Object.fromEntries(new FormData(event.currentTarget)))) setEditingId('');
  };
  return (<>
    <h1>Foods</h1>
    <h2>Add food</h2>
    <form className="panel" onSubmit={create('/admin/foods')}>
      <input name="name" placeholder="Name" required />
      <input name="price" type="number" min="1" placeholder="Price" required />
      <input name="category" placeholder="Category" required />
      <input name="description" placeholder="Description" />
      <input name="image" type="text" placeholder="Image URL or /images/path (optional)" />
      <label>Upload food image<input type="file" accept="image/*" disabled={uploading} onChange={handleUpload} /></label>
      <button className="btn" disabled={uploading}>{uploading ? 'Uploading…' : 'Add food'}</button>
    </form>
    <h2>Manage foods</h2>
    <div className="grid">{menu.map((food) => <article className="food-admin-card" key={food._id}>
      {food.image && <img src={food.image} alt={food.name} loading="lazy" />}
      {editingId === food._id ? <form onSubmit={save(food._id)}>
        <input name="name" defaultValue={food.name} required placeholder="Name" />
        <input name="price" type="number" min="1" defaultValue={food.price} required placeholder="Price" />
        <input name="category" defaultValue={food.category} required placeholder="Category" />
        <input name="description" defaultValue={food.description} placeholder="Description" />
        <input name="image" type="text" defaultValue={food.image} placeholder="Image URL or /images/path (optional)" />
        <label>Upload replacement image<input type="file" accept="image/*" disabled={uploading} onChange={handleUpload} /></label>
        <button className="btn" disabled={uploading}>{uploading ? 'Uploading…' : 'Save changes'}</button>
        <button type="button" className="chip" onClick={() => setEditingId('')}>Cancel</button>
      </form> : <>
        <h3>{food.name}</h3><p>₹{food.price} · {food.category}</p><small>{food.available ? 'Available' : 'Unavailable'}</small>
        <div className="row">
          <button className="chip" onClick={() => setEditingId(food._id)}>Edit</button>
          <button className="chip" onClick={() => run(`/admin/foods/${food._id}`, 'PATCH', { available: !food.available })}>{food.available ? 'Mark unavailable' : 'Mark available'}</button>
          <button className="chip" onClick={() => confirm(`Delete ${food.name}?`) && run(`/admin/foods/${food._id}`, 'DELETE')}>Delete</button>
        </div>
      </>}
    </article>)}</div>
    {!menu.length && <p>No food items yet.</p>}
  </>);
}
