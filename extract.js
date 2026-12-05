(() => {
  const m = n => document.querySelector(`meta[name="${n}"],meta[property="${n}"]`)?.content || '';
  const yt = /youtube\.com$/.test(location.hostname) && location.pathname === '/watch';
  const root = yt ? document.querySelector('#description') : (document.querySelector('article,main,[role=main]') || document.body);
  const hs = [...document.querySelectorAll(yt ? 'h1' : 'h1,h2,h3')].slice(0, 12).map(h => h.innerText).join(' ');
  // innerText only: no input values, passwords or form data are read. Capped at 4000 chars, never stored.
  return { title: document.title, desc: m('description') || m('og:description'), headings: hs, text: (root?.innerText || '').replace(/\s+/g, ' ').slice(0, 4000) };
})()
