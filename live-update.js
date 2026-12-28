if ('serviceWorker' in navigator && window.isSecureContext) {
  (async () => {
    try {
      const serviceWorker = navigator.serviceWorker;
      const button = document.getElementById('live-update');
      const registration = await serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      let applying = false;

      function offerUpdate() {
        button.hidden = !(registration.waiting && serviceWorker.controller);
      }

      serviceWorker.addEventListener('controllerchange', () => {
        if (applying) location.reload();
        else offerUpdate();
      });
      button.addEventListener('click', () => {
        const waiting = registration.waiting;
        if (!waiting || !confirm('Restart to apply update? Any unsaved progress may be lost.')) return;
        applying = true;
        button.hidden = true;
        waiting.postMessage('ACTIVATE_UPDATE');
      });
      function watchInstall() {
        registration.installing?.addEventListener('statechange', offerUpdate);
      }
      registration.addEventListener('updatefound', watchInstall);
      watchInstall();
      offerUpdate();

      const check = () => registration.update().catch(error => {
        if (navigator.onLine) console.warn('Spyder-Net update check failed', error);
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) check();
      });
      window.addEventListener('online', check);
      setInterval(() => {
        if (!document.hidden && navigator.onLine) check();
      }, 60_000);
      check();
    } catch (error) {
      console.warn('Spyder-Net update unavailable', error);
    }
  })();
}
