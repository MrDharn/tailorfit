import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { downloadMeasurementSheet, OrderFull } from '../lib/pdf';
import { MEASUREMENT_FIELDS } from '../shared/measurements';
import { formatMoney } from '../shared/pricing';

const STATUSES = ['new', 'cutting', 'sewing', 'shipped'] as const;
const FILTERS = ['all', ...STATUSES] as const;

export default function Orders() {
  const [orders, setOrders] = useState<OrderFull[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('new');
  const [sel, setSel] = useState<OrderFull | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('orders').select('*').neq('status', 'pending_payment').neq('status', 'cancelled')
      .order('created_at', { ascending: false });
    const rows = (data ?? []) as OrderFull[];
    setOrders(rows);
    setSel((s) => (s ? rows.find((r) => r.id === s.id) ?? null : s));
  }, []);

  useEffect(() => {
    load();
    // live: a new paid order appears without refreshing
    const ch = supabase.channel('orders').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => load()).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [load]);

  async function setStatus(o: OrderFull, status: string) {
    const { error } = await supabase.from('orders').update({ status }).eq('id', o.id);
    if (error) alert(error.message);
    else load();
  }

  const shown = orders.filter((o) => filter === 'all' || o.status === filter);
  const count = (s: string) => orders.filter((o) => o.status === s).length;

  return (
    <div className="split">
      <div className="list">
        <div className="tabs">
          {FILTERS.map((f) => (
            <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
              {f}{f !== 'all' ? ` (${count(f)})` : ''}
            </button>
          ))}
        </div>
        {shown.length === 0 && <p className="muted">No orders here.</p>}
        {shown.map((o) => (
          <div key={o.id} className={`card order ${sel?.id === o.id ? 'sel' : ''}`} onClick={() => setSel(o)}>
            <span className="swatch" style={{ background: o.fabric_snapshot.color_hex }} />
            <div>
              <b>#{o.order_no} · {o.design_snapshot.name}</b>
              <div className="muted">{o.customer_name} · {new Date(o.created_at).toLocaleDateString()}</div>
            </div>
            <span className={`pill ${o.status}`}>{o.status}</span>
          </div>
        ))}
      </div>

      <div className="detail">
        {!sel ? <p className="muted">Select an order.</p> : (
          <div className="card">
            <h2>Order #{sel.order_no} <span className={`pill ${sel.status}`}>{sel.status}</span></h2>
            <p>
              <b>{sel.design_snapshot.name}</b> · {sel.options.length} · {sel.options.sleeve} sleeve · {sel.options.fit} fit<br />
              Fabric: {sel.fabric_snapshot.name} ({sel.fabric_metres} m) · Paid {formatMoney(sel.price_cents, sel.currency)}
            </p>
            <div className="row">
              {STATUSES.map((s) => (
                <button key={s} disabled={sel.status === s} className={sel.status === s ? 'active' : ''} onClick={() => setStatus(sel, s)}>
                  {s === 'new' ? 'New' : s[0].toUpperCase() + s.slice(1)}
                </button>
              ))}
              <button className="primary" onClick={() => downloadMeasurementSheet(sel)}>Download measurement sheet (PDF)</button>
            </div>

            <h3>Measurements (cm)</h3>
            <table>
              <tbody>
                {MEASUREMENT_FIELDS.map((f) => (
                  <tr key={f.key}>
                    <td>{f.label}</td>
                    <td><b>{sel.measurements_snapshot[f.key]}</b></td>
                    <td className="muted">{(sel.measurements_snapshot[f.key] / 2.54).toFixed(1)} in</td>
                    <td>{sel.edited_fields.includes(f.key) ? <span className="muted">edited by customer</span> : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3>Ship to</h3>
            <p>
              {sel.shipping.name}<br />{sel.shipping.line1}{sel.shipping.line2 ? `, ${sel.shipping.line2}` : ''}<br />
              {[sel.shipping.city, sel.shipping.state].filter(Boolean).join(', ')}, {sel.shipping.country}<br />
              {sel.shipping.phone} · {sel.customer_email}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
