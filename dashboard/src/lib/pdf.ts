import { jsPDF } from 'jspdf';
import { MEASUREMENT_FIELDS } from '../shared/measurements';

export interface OrderFull {
  id: string;
  order_no: number;
  status: string;
  created_at: string;
  design_snapshot: { name: string };
  fabric_snapshot: { name: string; color_hex: string };
  options: { length: string; sleeve: string; fit: string };
  measurements_snapshot: Record<string, number>;
  edited_fields: string[];
  fabric_metres: number;
  price_cents: number;
  currency: string;
  customer_name: string | null;
  customer_email: string | null;
  shipping: Record<string, string>;
  notes: string | null;
}

/** One-page printable measurement sheet with a "tape check" column for the tailor. */
export function downloadMeasurementSheet(o: OrderFull) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const L = 15;
  let y = 18;
  const line = (text: string, size = 11, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.text(text, L, y);
    y += size * 0.5 + 2;
  };

  line(`MEASUREMENT SHEET  -  Order #${o.order_no}`, 18, true);
  line(`Placed ${new Date(o.created_at).toLocaleDateString()}   |   Status: ${o.status.toUpperCase()}`, 10);
  y += 3;

  line('Customer', 12, true);
  line(`${o.customer_name ?? ''}   ${o.customer_email ?? ''}`);
  line(`Phone: ${o.shipping.phone ?? ''}`);
  y += 2;

  line('Dress', 12, true);
  line(`${o.design_snapshot.name}`);
  line(`Length: ${o.options.length}    Sleeve: ${o.options.sleeve}    Fit: ${o.options.fit}`);
  line(`Fabric: ${o.fabric_snapshot.name}    Metres needed: ${o.fabric_metres} m`);
  y += 3;

  line('Measurements (cm)', 12, true);
  // table header
  const cols = { name: L, cm: L + 62, inch: L + 90, tape: L + 118 };
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Measurement', cols.name, y);
  doc.text('cm', cols.cm, y);
  doc.text('inch', cols.inch, y);
  doc.text('Tape check', cols.tape, y);
  y += 2;
  doc.line(L, y, 195, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  for (const f of MEASUREMENT_FIELDS) {
    const v = o.measurements_snapshot[f.key];
    const edited = o.edited_fields.includes(f.key);
    doc.text(`${f.label}${edited ? '  *' : ''}`, cols.name, y);
    doc.text(String(v), cols.cm, y);
    doc.text((v / 2.54).toFixed(1), cols.inch, y);
    doc.rect(cols.tape, y - 5, 30, 7); // empty box to write the tape reading
    y += 10;
  }
  doc.setFontSize(9);
  doc.text('* customer typed this value herself (from tape measure or by editing the AI result)', L, y);
  y += 8;

  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Ship to', L, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  const s = o.shipping;
  for (const t of [s.name, s.line1, s.line2, [s.city, s.state].filter(Boolean).join(', '), s.country, s.phone]) {
    if (t) { doc.text(String(t), L, y); y += 5.5; }
  }
  if (o.notes) { y += 3; doc.text(`Notes: ${o.notes}`, L, y); }

  doc.save(`order-${o.order_no}-measurements.pdf`);
}
