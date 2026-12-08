-- Starter catalogue so the app has something to show on day one.
-- The designer can edit/replace all of this from the dashboard.
insert into public.fabrics (name, color_hex, price_per_metre_cents) values
  ('Ankara - Sunset Wax Print', '#D2691E', 1800),
  ('Ankara - Royal Blue', '#1F3A93', 1800),
  ('Aso Oke - Gold', '#B8860B', 4200),
  ('Plain Crepe - Emerald', '#0B6E4F', 1400),
  ('Plain Crepe - Black', '#111111', 1400),
  ('Lace - Ivory', '#F3EBDD', 3500);

insert into public.designs (name, description, silhouette, neckline, base_price_cents) values
  ('Lagos Wrap', 'A flattering wrap dress that follows your waist.', 'wrap', 'v', 9000),
  ('Accra A-line', 'Fitted bodice with a flowing A-line skirt.', 'aline', 'round', 8500),
  ('Nairobi Sheath', 'Elegant column dress, close through the hip.', 'sheath', 'square', 9500),
  ('Dakar Mermaid', 'Hugs the hip, flares from the knee.', 'mermaid', 'boat', 11000);
