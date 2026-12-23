(() => {
  const room = new URLSearchParams(location.search).get('room');
  if (!room) return;
  const url = '/api/' + encodeURIComponent(room);
  let current = 0, expected = 0, pending = null, ready = false;
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow ||
        event.data?.deck !== 'slide') return;
    current = event.data.i;
    if (ready && current !== expected) pending = current;
  });
  async function sync() {
    try {
      if (!D() || !current) return;
      if (pending !== null) {
        const slide = pending;
        const response = await fetch(url, {
          method: 'POST', headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({slide})
        });
        if (!response.ok) return;
        if (pending === slide) pending = null;
      }
      const response = await fetch(url, {cache: 'no-store'});
      if (!response.ok) return;
      const state = await response.json();
      if (pending !== null) return;
      expected = state.slide;
      ready = true;
      if (current !== expected) D().show(expected);
    } catch {
      // Retry on the next poll after a transient local connection failure.
    } finally {
      setTimeout(sync, 300);
    }
  }
  sync();
})();
