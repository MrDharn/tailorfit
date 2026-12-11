import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import Orders from './pages/Orders';
import Catalogue from './pages/Catalogue';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [page, setPage] = useState<'orders' | 'catalogue'>('orders');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return setRole(null);
    // supabase.from('profiles').select('role').eq('id', session.user.id).single().then(({ data }) => setRole(data?.role ?? 'customer'));
        supabase.from('profiles').select('role').eq('id', session.user.id).single().then(({ data, error }) => {
      if (error) console.error('profile read failed', error);
      setRole(data?.role ?? `customer (error: ${error?.message ?? 'none'})`);
    });
  }, [session]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setErr(error?.message ?? '');
  }

  if (!session) {
    return (
      <form className="card login" onSubmit={login}>
        <h2>TailorFit designer login</h2>
        <label>Email<input value={email} onChange={(e) => setEmail(e.target.value)} type="email" /></label>
        <label>Password<input value={password} onChange={(e) => setPassword(e.target.value)} type="password" /></label>
        {err && <p className="err">{err}</p>}
        <button className="primary">Sign in</button>
      </form>
    );
  }
  if (role && role !== 'designer') {
    return (
      <div className="card login">
        <p>This account is not a designer account.</p>
        <p className="muted">Signed in as: {session.user.email} | role read: {String(role)}</p>
        <button onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
    );
  }

  return (
    <>
      <header>
        <b>TailorFit</b>
        <nav>
          <button className={page === 'orders' ? 'active' : ''} onClick={() => setPage('orders')}>Orders</button>
          <button className={page === 'catalogue' ? 'active' : ''} onClick={() => setPage('catalogue')}>Designs &amp; fabrics</button>
        </nav>
        <button onClick={() => supabase.auth.signOut()}>Sign out</button>
      </header>
      <main>{page === 'orders' ? <Orders /> : <Catalogue />}</main>
    </>
  );
}
