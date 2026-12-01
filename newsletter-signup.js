/* Public Social Worker signup. No admin credential is sent to the browser. */
(() => {
  const form = document.getElementById('newsletter-form');
  if (!form) return;
  const button = form.querySelector('button[type="submit"]');
  const status = document.getElementById('newsletter-status');
  let busy = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !form.reportValidity()) return;
    const fields = new FormData(form);
    const payload = Object.fromEntries(['first_name', 'last_name', 'email', 'website'].map(name => [name, String(fields.get(name) || '').trim()]));
    if (!fields.get('consent')) return;
    busy = true; button.disabled = true; button.textContent = 'Subscribing…';
    status.textContent = '';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('https://socialworker.noahgrove.com/api/public-newsletter-subscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({...payload, consent: true, source: 'noahgrove_website'}),
        credentials: 'omit', signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true || result.subscribed !== true) {
        throw new Error(result.error || 'Your signup could not be confirmed. Please try again.');
      }
      form.reset(); status.textContent = 'You’re subscribed to Noah’s World in Print. Thanks for joining me!';
      window.NoahStats?.track?.('newsletter_subscribed', {meta: {source: 'homepage'}});
    } catch (error) {
      status.textContent = error.name === 'AbortError' ? 'Your signup could not be confirmed. Please try again.' : error.message === 'Failed to fetch' ? 'Could not connect. Please try again in a moment.' : error.message;
    } finally {
      clearTimeout(timeout); busy = false; button.disabled = false; button.textContent = 'Subscribe';
    }
  });
})();
