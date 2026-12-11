import { useEffect, useState } from 'react';

const API = '/api';
const escapeText = value => String(value ?? '');

function Button({ children, ...props }) { return <button className="button button-dark" {...props}>{children}</button>; }

function InquiryForm() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState({ text: '', error: false });
  async function submit(event) {
    event.preventDefault(); const form = event.currentTarget; setBusy(true); setResult({ text: '', error: false });
    const values = Object.fromEntries(new FormData(form));
    try {
      const response = await fetch(`${API}/inquiries`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(values) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Could not send your note.');
      form.reset(); setResult({ text: data.message, error: false });
    } catch (error) { setResult({ text: error.message, error: true }); }
    finally { setBusy(false); }
  }
  return <form className="contact-form" onSubmit={submit}>
    <div className="form-heading"><span>01 — LET’S TALK</span><span>YOUR DETAILS</span></div>
    <label>Your name<input name="name" autoComplete="name" placeholder="How should we address you?" required minLength="2" maxLength="100" /></label>
    <div className="form-row"><label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required /></label><label>Mobile number<input name="mobile" type="tel" autoComplete="tel" placeholder="+1 555 000 0000" required /></label></div>
    <label>What are you dreaming up? <span className="optional">OPTIONAL</span><textarea name="message" rows="3" maxLength="1000" placeholder="An occasion, an idea, or just a question…" /></label>
    <Button type="submit" disabled={busy}>{busy ? 'Sending your note…' : 'Send your note'} <span>↗</span></Button>
    <p className="form-privacy">Your details stay with our studio. We’ll only use them to reply to your note.</p>
    <div className={`form-result ${result.error ? 'error' : ''}`} role="status">{result.text}</div>
  </form>;
}

function OwnerDialog({ close, reloadPortfolio }) {
  const [token, setToken] = useState(sessionStorage.getItem('atelier-owner-token') || '');
  const [inquiries, setInquiries] = useState([]);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const authFetch = (url, options = {}) => fetch(`${API}${url}`, { ...options, headers: { ...(options.headers || {}), authorization: `Bearer ${token}` } });

  async function refresh() {
    setLoading(true); setError('');
    try {
      const [ir, pr] = await Promise.all([authFetch('/owner/inquiries'), fetch(`${API}/portfolio`)]);
      if (!ir.ok) throw new Error('Your studio session expired. Please sign in again.');
      setInquiries(await ir.json()); const portfolio = await pr.json(); setItems(portfolio.items || []);
    } catch (e) { setError(e.message); setToken(''); sessionStorage.removeItem('atelier-owner-token'); }
    finally { setLoading(false); }
  }
  useEffect(() => { if (token) refresh(); }, [token]);

  async function login(event) {
    event.preventDefault(); setError('');
    const password = new FormData(event.currentTarget).get('password');
    try {
      const response = await fetch(`${API}/owner/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Could not sign in.');
      sessionStorage.setItem('atelier-owner-token', data.token); setToken(data.token);
    } catch (e) { setError(e.message); }
  }
  async function upload(event) {
    event.preventDefault(); setError(''); const element = event.currentTarget;
    const form = new FormData(element);
    try {
      const response = await authFetch('/owner/portfolio', { method: 'POST', body: form });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Upload failed.');
      element.reset(); await refresh(); reloadPortfolio();
    } catch (e) { setError(e.message); }
  }
  async function removeItem(id) {
    if (!window.confirm('Remove this piece from your portfolio?')) return;
    const response = await authFetch(`/owner/portfolio/${id}`, { method: 'DELETE' });
    if (!response.ok) { const data = await response.json(); setError(data.error || 'Could not remove item.'); return; }
    await refresh(); reloadPortfolio();
  }
  async function toggleInquiry(id) {
    const response = await authFetch(`/owner/inquiries/${id}`, { method: 'PATCH' });
    if (response.ok) refresh();
  }
  function signOut() { sessionStorage.removeItem('atelier-owner-token'); setToken(''); setInquiries([]); setItems([]); }

  return <div className="owner-dialog" role="dialog" aria-modal="true" aria-label="Studio access" onMouseDown={e => e.target === e.currentTarget && close()}>
    <div className="owner-panel"><button className="dialog-close" onClick={close} aria-label="Close">×</button>
      {!token ? <form className="admin-form" onSubmit={login}><div className="eyebrow"><i /> PRIVATE STUDIO AREA</div><h2>Welcome back.</h2><p>Sign in to add new work and see who’s getting in touch.</p><label>Studio password<input name="password" type="password" autoComplete="current-password" required autoFocus /></label><Button type="submit">Enter the studio <span>↗</span></Button>{error && <div className="form-result error">{error}</div>}</form> : <>
        <div className="admin-top"><div><div className="eyebrow"><i /> PRIVATE STUDIO AREA</div><h2>Studio dashboard</h2><p>Portfolio and client notes, all in one place.</p></div><button className="small-button" onClick={signOut}>Sign out</button></div>
        {error && <div className="form-result error">{error}</div>}{loading && <p>Refreshing studio…</p>}
        <div className="admin-columns"><section><h3>Client notes <span className="status-tag">{inquiries.filter(x => x.status === 'new').length} new</span></h3>
          {inquiries.length ? inquiries.map(item => <article className="inquiry-card" key={item.id}><div className="inquiry-card-head"><h4>{escapeText(item.name)}</h4><time>{new Date(item.createdAt).toLocaleDateString()}</time></div><p><a className="contact-link" href={`mailto:${encodeURIComponent(item.email)}`}>{escapeText(item.email)}</a> · <a className="contact-link" href={`tel:${encodeURIComponent(item.mobile)}`}>{escapeText(item.mobile)}</a></p>{item.message && <p className="message">“{escapeText(item.message)}”</p>}<div className="inquiry-actions"><span className={`status-tag ${item.status}`}>{item.status}</span><button className="small-button" onClick={() => toggleInquiry(item.id)}>{item.status === 'new' ? 'Mark contacted' : 'Mark new'}</button></div></article>) : <p>No notes yet. New client inquiries will appear here.</p>}
        </section><section><h3>Your portfolio</h3><form className="upload-form" onSubmit={upload}><label>Piece title<input name="title" required minLength="2" maxLength="100" placeholder="e.g. The Sunday Set" /></label><label>Category<input name="category" maxLength="60" placeholder="Made to measure" /></label><label>Choose an image<input name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" required /></label><Button type="submit">Add to portfolio <span>↗</span></Button></form><div className="admin-work-list">{items.map(item => <article className="admin-work-card" key={item.id}><img src={item.image} alt={item.title} /><button onClick={() => removeItem(item.id)} aria-label={`Remove ${item.title}`}>×</button><p>{item.title}</p></article>)}</div></section></div>
      </>}
    </div>
  </div>;
}

export default function App() {
  const [portfolio, setPortfolio] = useState({ items: [] });
  const [ownerOpen, setOwnerOpen] = useState(false);
  async function reloadPortfolio() {
    try { const response = await fetch(`${API}/portfolio`); if (response.ok) setPortfolio(await response.json()); } catch { /* API may be starting */ }
  }
  useEffect(() => { reloadPortfolio(); }, []);
  return <>
    <header className="topbar"><a className="brand" href="#home"><span className="brand-mark">P</span><span>PRAVYA BOUTIQUE</span></a><nav><a href="#collection">The collection</a><a href="#studio">Our approach</a><a className="nav-cta" href="#contact">Start a conversation <span>↗</span></a></nav><a className="mobile-nav" href="#contact">Contact</a></header>
    <main>
      <section className="hero" id="home"><div className="hero-copy"><div className="eyebrow"><i /> MADE SLOWLY, WORN FOREVER</div><h1>Made for the<br /><em>moments that matter.</em></h1><p>Thoughtful tailoring, considered details, and clothes that feel like you.</p><a className="button button-dark" href="#collection">Explore the collection <span>↓</span></a><div className="hero-note"><span className="note-line" /> INDEPENDENT STUDIO · EST. 2018</div></div><div className="hero-visual"><img src="https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1200&q=85" alt="A considered look from Pravya Boutique" /><div className="image-caption"><span>01 / THE EVERYDAY EDIT</span><span>Designed to feel like yours</span></div><div className="vertical-label">PRAVYA BOUTIQUE · STUDIO NOTES</div></div><div className="hero-stamp">CRAFTED<br />WITH CARE<br /><span>✳</span></div></section>
      <section className="intro-band" id="studio"><div className="intro-label">A LITTLE ABOUT US</div><p>Good clothes do more than fit.<br />They make you <em>feel like yourself.</em></p><a href="#contact">Get to know the studio <span>↗</span></a></section>
      <section className="collection section-wrap" id="collection"><div className="section-heading"><div><div className="eyebrow"><i /> THE STUDIO PORTFOLIO</div><h2>Pieces with <em>a point of view.</em></h2></div><span className="collection-count">01 — {String(portfolio.items?.length || 0).padStart(2, '0')}</span></div><div className="collection-grid">{portfolio.items?.length ? portfolio.items.map((item, index) => <article className="work-card" key={item.id}><div className="work-image"><img src={item.image} alt={item.title} loading="lazy" /><span className="work-index">{String(index + 1).padStart(2, '0')} / STUDIO</span></div><div className="work-info"><div><h3>{item.title}</h3><p>{item.category}</p></div><a className="work-arrow" href="#contact" aria-label={`Ask about ${item.title}`}>↗</a></div></article>) : <div className="empty-state"><span>✳</span><p>Our latest work is being gathered here.</p><small>Check back soon for a little studio inspiration.</small></div>}</div><div className="collection-foot"><span>Every piece begins with a conversation.</span><a className="text-link" href="#contact">Let’s make something yours <span>↗</span></a></div></section>
      <section className="quote-section"><span className="quote-mark">“</span><blockquote>Made for your life,<br /><em>and all the lovely things in it.</em></blockquote><span className="quote-byline">A NOTE FROM THE STUDIO</span></section>
      <section className="contact-section" id="contact"><div className="contact-aside"><div className="eyebrow"><i /> YOUR NEXT CHAPTER</div><h2>Something on<br /><em>your mind?</em></h2><p>Tell us a little about what you’re looking for. We’ll be in touch personally to talk it through.</p><div className="contact-detail"><span className="detail-icon">✳</span><span>Thoughtful work starts<br />with a hello.</span></div></div><InquiryForm /></section>
    </main>
    <footer><a className="brand footer-brand" href="#home"><span className="brand-mark">P</span><span>PRAVYA BOUTIQUE</span></a><span>Made slowly, worn forever.</span><button className="owner-link" onClick={() => setOwnerOpen(true)}>Studio access</button><span>© {new Date().getFullYear()} Pravya Boutique</span></footer>
    {ownerOpen && <OwnerDialog close={() => setOwnerOpen(false)} reloadPortfolio={reloadPortfolio} />}
  </>;
}
