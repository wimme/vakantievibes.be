declare global {
  interface Window {
    _paq?: (string | number)[][];
  }
}

interface AnalyticsOptions {
  window: Window;
  document: Document;
  production: boolean;
  trackerUrl: string;
  siteId: number;
  labels: {
    enable: string;
    disable: string;
    storageError: string;
    preview: string;
  };
}

export function initializeAnalytics({ window, document, production, trackerUrl, siteId, labels }: AnalyticsOptions) {
  const settings = document.querySelector<HTMLElement>('[data-analytics-settings]');
  const button = settings?.querySelector<HTMLButtonElement>('[data-analytics-toggle]');
  const status = settings?.querySelector<HTMLElement>('[data-analytics-status]');
  const key = 'vakantievibes-analytics-opt-out';

  if (!settings || !button || !status) {
    console.error('Analytics settings are missing.');
    return;
  }

  settings.hidden = false;
  let optedOut: boolean;
  try {
    optedOut = window.localStorage.getItem(key) === '1';
  } catch (error) {
    console.error('Could not read analytics preference:', error);
    status.textContent = labels.storageError;
    button.hidden = true;
    return;
  }

  button.textContent = optedOut ? labels.enable : labels.disable;
  button.addEventListener('click', () => {
    try {
      if (optedOut) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, '1');
    } catch (error) {
      console.error('Could not save analytics preference:', error);
      status.textContent = labels.storageError;
      return;
    }
    window.location.reload();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) window.location.reload();
  });

  if (!optedOut && production && window.location.origin === 'https://vakantievibes.be') {
    window._paq = window._paq || [];
    window._paq.push(['disableCookies']);
    window._paq.push(['setTrackerUrl', `${trackerUrl}matomo.php`]);
    window._paq.push(['setSiteId', siteId]);
    window._paq.push(['setCustomUrl', `${window.location.origin}${window.location.pathname}`]);
    if (document.referrer) {
      window._paq.push(['setReferrerUrl', new URL(document.referrer).origin]);
    }
    window._paq.push(['trackPageView']);
    const script = document.createElement('script');
    script.async = true;
    script.src = `${trackerUrl}matomo.js`;
    script.addEventListener('error', () => console.error('Could not load Matomo.'));
    document.head.append(script);
  } else if (!production || window.location.origin !== 'https://vakantievibes.be') {
    status.textContent = labels.preview;
  }
}
