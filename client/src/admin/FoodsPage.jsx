import { useMemo, useState } from 'react';

const MASTER_OPTIONS = [
  { id: 'rice_master', label: 'Rice Master' },
  { id: 'juice_master', label: 'Juice Master' }
];

export default function FoodsPage({ menu, run, upload, uploading }) {
  const [editingId, setEditingId] = useState('');
  const [addingMaster, setAddingMaster] = useState('');
  const [selectedMaster, setSelectedMaster] = useState('rice_master');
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
  const counts = useMemo(() => ({
    total: menu.length,
    rice_master: menu.filter((food) => food.master === 'rice_master').length,
    juice_master: menu.filter((food) => food.master === 'juice_master').length
  }), [menu]);
  const visibleFoods = menu.filter((food) => food.master === selectedMaster);
  const categories = [...visibleFoods.reduce((groups, food) => {
    const category = food.category || 'Other';
    const items = groups.get(category) || [];
    items.push(food);
    groups.set(category, items);
    return groups;
  }, new Map())].sort(([first], [second]) => first.localeCompare(second));
  const addFood = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (await run('/admin/foods', 'POST', Object.fromEntries(new FormData(form)))) {
      form.reset();
      setAddingMaster('');
    }
  };
  return (<>
    <h1>Foods</h1>
    <div className="orders-summary food-count-summary">
      <article><small>Total foods</small><b>{counts.total}</b></article>
      <article><small>Rice Master foods</small><b>{counts.rice_master}</b></article>
      <article><small>Juice Master foods</small><b>{counts.juice_master}</b></article>
    </div>

    <section className="food-add-section">
      <h2>Add food</h2>
      <div className="food-master-actions">
        {MASTER_OPTIONS.map((master) => <button
          className="btn"
          key={master.id}
          type="button"
          aria-expanded={addingMaster === master.id}
          onClick={() => setAddingMaster((current) => current === master.id ? '' : master.id)}
        >Add {master.label} food</button>)}
      </div>
      {addingMaster && <form className="panel food-add-form" onSubmit={addFood}>
        <h3>New {MASTER_OPTIONS.find((master) => master.id === addingMaster)?.label} food</h3>
        <input name="name" placeholder="Name" required />
        <input name="price" type="number" min="1" placeholder="Price" required />
        <input name="category" placeholder="Category" required />
        <input type="hidden" name="master" value={addingMaster} />
        <input name="description" placeholder="Description" />
        <input name="image" type="text" placeholder="Image URL or /images/path (optional)" />
        <label>Upload food image<input type="file" accept="image/*" disabled={uploading} onChange={handleUpload} /></label>
        <div className="row">
          <button className="btn" disabled={uploading}>{uploading ? 'Uploading…' : `Add to ${MASTER_OPTIONS.find((master) => master.id === addingMaster)?.label}`}</button>
          <button className="chip" type="button" onClick={() => setAddingMaster('')}>Cancel</button>
        </div>
      </form>}
    </section>

    <section className="food-manage-section">
      <h2>Manage foods</h2>
      <div className="food-master-tabs" aria-label="Filter foods by master">
        {MASTER_OPTIONS.map((master) => <button
          className={selectedMaster === master.id ? 'btn' : 'chip'}
          key={master.id}
          type="button"
          aria-pressed={selectedMaster === master.id}
          onClick={() => setSelectedMaster(master.id)}
        >{master.label} · {counts[master.id]}</button>)}
      </div>

      {!visibleFoods.length && <p className="empty-state">No foods assigned to this list yet.</p>}
      {categories.map(([category, foods]) => <section className="food-category-section" key={category}>
        <h3>{category} <small>({foods.length})</small></h3>
        <div className="grid">{foods.map((food) => <article className="food-admin-card" key={food._id}>
          {food.image && <img src={food.image} alt={food.name} loading="lazy" />}
          {editingId === food._id ? <form onSubmit={save(food._id)}>
            <input name="name" defaultValue={food.name} required placeholder="Name" />
            <input name="price" type="number" min="1" defaultValue={food.price} required placeholder="Price" />
            <input name="category" defaultValue={food.category} required placeholder="Category" />
            <label>Assigned master<select name="master" defaultValue={food.master || ''} required><option value="" disabled>Select a master</option><option value="rice_master">Rice Master</option><option value="juice_master">Juice Master</option></select></label>
            <input name="description" defaultValue={food.description} placeholder="Description" />
            <input name="image" type="text" defaultValue={food.image} placeholder="Image URL or /images/path (optional)" />
            <label>Upload replacement image<input type="file" accept="image/*" disabled={uploading} onChange={handleUpload} /></label>
            <button className="btn" disabled={uploading}>{uploading ? 'Uploading…' : 'Save changes'}</button>
            <button type="button" className="chip" onClick={() => setEditingId('')}>Cancel</button>
          </form> : <>
            <h3>{food.name}</h3><p>₹{food.price} · {food.category}</p><small>{food.available ? 'Available' : 'Unavailable'} · {food.master === 'rice_master' ? 'Rice Master' : food.master === 'juice_master' ? 'Juice Master' : 'Not assigned'}</small>
            <div className="row">
              <button className="chip" onClick={() => setEditingId(food._id)}>Edit</button>
              <button className="chip" onClick={() => run(`/admin/foods/${food._id}`, 'PATCH', { available: !food.available })}>{food.available ? 'Mark unavailable' : 'Mark available'}</button>
              <button className="chip" onClick={() => confirm(`Delete ${food.name}?`) && run(`/admin/foods/${food._id}`, 'DELETE')}>Delete</button>
            </div>
          </>}
        </article>)}</div>
      </section>)}
    </section>
  </>);
}
