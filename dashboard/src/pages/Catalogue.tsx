import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { FITS, LENGTHS, SLEEVES } from '../shared/pricing';

/* ---------- helpers ---------- */
const toCents = (v: string) => Math.round(parseFloat(v || '0') * 100);
const toMajor = (c: number) => (c / 100).toFixed(2);

async function uploadImage(file: File, folder: string): Promise<string> {
  const path = `${folder}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`;
  const { error } = await supabase.storage.from('catalogue').upload(path, file);
  if (error) throw error;
  return supabase.storage.from('catalogue').getPublicUrl(path).data.publicUrl;
}

interface Fabric { id?: string; name: string; color_hex: string; image_url: string | null; price_per_metre_cents: number; in_stock: boolean; active: boolean }
interface Design {
  id?: string; name: string; description: string; image_url: string | null;
  silhouette: string; neckline: string; base_price_cents: number;
  metres_by_length: Record<string, number>; length_adjust_cents: Record<string, number>;
  sleeve_adjust_cents: Record<string, number>; fit_adjust_cents: Record<string, number>;
  lengths: string[]; sleeves: string[]; fits: string[]; fabric_ids: string[]; active: boolean;
}

const blankFabric: Fabric = { name: '', color_hex: '#8B4513', image_url: null, price_per_metre_cents: 1500, in_stock: true, active: true };
const blankDesign: Design = {
  name: '', description: '', image_url: null, silhouette: 'aline', neckline: 'round', base_price_cents: 8000,
  metres_by_length: { mini: 1.5, knee: 2, midi: 2.5, maxi: 3.2 },
  length_adjust_cents: { mini: 0, knee: 0, midi: 1000, maxi: 2500 },
  sleeve_adjust_cents: { sleeveless: 0, short: 500, elbow: 800, long: 1200 },
  fit_adjust_cents: { fitted: 1000, regular: 0, relaxed: 0 },
  lengths: [...LENGTHS], sleeves: [...SLEEVES], fits: [...FITS], fabric_ids: [], active: true,
};

function toggle(list: string[], v: string) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

/* ---------- fabrics ---------- */
function Fabrics() {
  const [rows, setRows] = useState<Fabric[]>([]);
  const [f, setF] = useState<Fabric>(blankFabric);
  const load = useCallback(async () => {
    const { data } = await supabase.from('fabrics').select('*').order('created_at', { ascending: false });
    setRows((data ?? []) as Fabric[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save() {
    const { error } = await supabase.from('fabrics').upsert(f);
    if (error) return alert(error.message);
    setF(blankFabric);
    load();
  }

  return (
    <div className="split">
      <div className="list">
        {rows.map((r) => (
          <div key={r.id} className="card order" onClick={() => setF(r)}>
            <span className="swatch" style={{ background: r.color_hex }} />
            <div><b>{r.name}</b><div className="muted">${toMajor(r.price_per_metre_cents)}/m {r.in_stock ? '' : '· out of stock'}</div></div>
            <span className={`pill ${r.active ? 'shipped' : 'cancelled'}`}>{r.active ? 'live' : 'hidden'}</span>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>{f.id ? 'Edit fabric' : 'Add fabric'}</h3>
        <label>Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Colour (shown on the customer's dress)<input type="color" value={f.color_hex} onChange={(e) => setF({ ...f, color_hex: e.target.value })} /></label>
        <label>Price per metre<input type="number" step="0.01" value={toMajor(f.price_per_metre_cents)} onChange={(e) => setF({ ...f, price_per_metre_cents: toCents(e.target.value) })} /></label>
        <label>Photo<input type="file" accept="image/*" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setF({ ...f, image_url: await uploadImage(file, 'fabrics') }); }} /></label>
        {f.image_url && <img src={f.image_url} alt="" className="thumb" />}
        <label className="check"><input type="checkbox" checked={f.in_stock} onChange={(e) => setF({ ...f, in_stock: e.target.checked })} /> In stock</label>
        <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Show to customers</label>
        <div className="row">
          <button className="primary" disabled={!f.name} onClick={save}>Save fabric</button>
          {f.id && <button onClick={() => setF(blankFabric)}>New</button>}
        </div>
      </div>
    </div>
  );
}

/* ---------- designs ---------- */
function Designs() {
  const [rows, setRows] = useState<Design[]>([]);
  const [fabrics, setFabrics] = useState<Fabric[]>([]);
  const [d, setD] = useState<Design>(blankDesign);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from('designs').select('*').order('created_at', { ascending: false }),
      supabase.from('fabrics').select('*').order('name'),
    ]);
    setRows((a.data ?? []) as Design[]);
    setFabrics((b.data ?? []) as Fabric[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function save() {
    const { error } = await supabase.from('designs').upsert(d);
    if (error) return alert(error.message);
    setD(blankDesign);
    load();
  }

  const moneyMap = (key: 'length_adjust_cents' | 'sleeve_adjust_cents' | 'fit_adjust_cents', keys: readonly string[], title: string) => (
    <fieldset>
      <legend>{title} (extra price)</legend>
      {keys.map((k) => (
        <label key={k} className="inline">{k}
          <input type="number" step="0.01" value={toMajor(d[key][k] ?? 0)}
            onChange={(e) => setD({ ...d, [key]: { ...d[key], [k]: toCents(e.target.value) } })} />
        </label>
      ))}
    </fieldset>
  );

  return (
    <div className="split">
      <div className="list">
        {rows.map((r) => (
          <div key={r.id} className="card order" onClick={() => setD(r)}>
            {r.image_url ? <img className="thumb sm" src={r.image_url} alt="" /> : <span className="swatch" />}
            <div><b>{r.name}</b><div className="muted">{r.silhouette} · from ${toMajor(r.base_price_cents)}</div></div>
            <span className={`pill ${r.active ? 'shipped' : 'cancelled'}`}>{r.active ? 'live' : 'hidden'}</span>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>{d.id ? 'Edit design' : 'Add design'}</h3>
        <label>Name<input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
        <label>Description<textarea value={d.description ?? ''} onChange={(e) => setD({ ...d, description: e.target.value })} /></label>
        <label>Photo<input type="file" accept="image/*" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setD({ ...d, image_url: await uploadImage(file, 'designs') }); }} /></label>
        {d.image_url && <img src={d.image_url} alt="" className="thumb" />}
        <div className="row">
          <label>Shape (drawn on her avatar)
            <select value={d.silhouette} onChange={(e) => setD({ ...d, silhouette: e.target.value })}>
              {['aline', 'sheath', 'wrap', 'mermaid', 'empire'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>Neckline
            <select value={d.neckline} onChange={(e) => setD({ ...d, neckline: e.target.value })}>
              {['round', 'v', 'square', 'boat'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        </div>
        <label>Base price (your tailoring charge)<input type="number" step="0.01" value={toMajor(d.base_price_cents)} onChange={(e) => setD({ ...d, base_price_cents: toCents(e.target.value) })} /></label>

        <fieldset>
          <legend>Fabric metres needed (standard size)</legend>
          {LENGTHS.map((k) => (
            <label key={k} className="inline">{k}
              <input type="number" step="0.05" value={d.metres_by_length[k] ?? 0} onChange={(e) => setD({ ...d, metres_by_length: { ...d.metres_by_length, [k]: parseFloat(e.target.value || '0') } })} />
            </label>
          ))}
        </fieldset>
        {moneyMap('length_adjust_cents', LENGTHS, 'Length')}
        {moneyMap('sleeve_adjust_cents', SLEEVES, 'Sleeve')}
        {moneyMap('fit_adjust_cents', FITS, 'Fit')}

        <fieldset>
          <legend>Options customers can choose</legend>
          <div className="row">
            {LENGTHS.map((k) => <label key={k} className="check"><input type="checkbox" checked={d.lengths.includes(k)} onChange={() => setD({ ...d, lengths: toggle(d.lengths, k) })} />{k}</label>)}
          </div>
          <div className="row">
            {SLEEVES.map((k) => <label key={k} className="check"><input type="checkbox" checked={d.sleeves.includes(k)} onChange={() => setD({ ...d, sleeves: toggle(d.sleeves, k) })} />{k}</label>)}
          </div>
          <div className="row">
            {FITS.map((k) => <label key={k} className="check"><input type="checkbox" checked={d.fits.includes(k)} onChange={() => setD({ ...d, fits: toggle(d.fits, k) })} />{k}</label>)}
          </div>
        </fieldset>

        <fieldset>
          <legend>Fabrics for this design (none ticked = all fabrics)</legend>
          <div className="row">
            {fabrics.map((f) => (
              <label key={f.id} className="check">
                <input type="checkbox" checked={d.fabric_ids.includes(f.id!)} onChange={() => setD({ ...d, fabric_ids: toggle(d.fabric_ids, f.id!) })} />{f.name}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="check"><input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} /> Show to customers</label>
        <div className="row">
          <button className="primary" disabled={!d.name || !d.lengths.length || !d.sleeves.length || !d.fits.length} onClick={save}>Save design</button>
          {d.id && <button onClick={() => setD(blankDesign)}>New</button>}
        </div>
      </div>
    </div>
  );
}

export default function Catalogue() {
  const [tab, setTab] = useState<'designs' | 'fabrics'>('designs');
  return (
    <>
      <div className="tabs">
        <button className={tab === 'designs' ? 'active' : ''} onClick={() => setTab('designs')}>Designs</button>
        <button className={tab === 'fabrics' ? 'active' : ''} onClick={() => setTab('fabrics')}>Fabrics</button>
      </div>
      {tab === 'designs' ? <Designs /> : <Fabrics />}
    </>
  );
}
