import { useEffect, useState } from 'react';
import { Download, Share, Plus, X } from 'lucide-react';

const DISMISS_KEY = 'nordonia-install-dismissed';

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/** Tracks whether this browser can install the app (Android/desktop prompt, or iPhone/iPad instructions). */
export function useInstall() {
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [help, setHelp] = useState(false);
  const [dismissed, setDismissed] = useState(wasDismissed);

  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault();
      setDeferred(event);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const ios = isIos();
  const available = !installed && (Boolean(deferred) || ios);

  async function install() {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice.catch(() => {});
      setDeferred(null);
    } else {
      setHelp(true);
    }
  }

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch { /* storage unavailable */ }
  }

  return { available, install, help, closeHelp: () => setHelp(false), dismissed, dismiss };
}

/** Button in the header (desktop and tablets). */
export function InstallHeaderButton({ install }) {
  if (!install.available) return null;
  return (
    <button className="iconBtn install" onClick={install.install} aria-label="Install app">
      <Download size={16} /><span>Install app</span>
    </button>
  );
}

/** Slim bar under the header on phones. */
export function InstallBar({ install }) {
  if (!install.available || install.dismissed) return null;
  return (
    <div className="installBar">
      <span>Add Nordonia Athletics to your home screen</span>
      <button onClick={install.install}>Install</button>
      <button className="dismiss" onClick={install.dismiss} aria-label="Dismiss"><X size={16} /></button>
    </div>
  );
}

/** iPhone / iPad don't offer an install prompt, so show the two taps instead. */
export function InstallHelp({ install }) {
  if (!install.help) return null;
  return (
    <div className="sheetBackdrop" onClick={install.closeHelp}>
      <div className="sheet" role="dialog" aria-label="Install on iPhone or iPad" onClick={(e) => e.stopPropagation()}>
        <button className="sheetClose" onClick={install.closeHelp} aria-label="Close"><X size={18} /></button>
        <h3>Install on your iPhone or iPad</h3>
        <ol>
          <li><Share size={18} /><span>Tap the <b>Share</b> button in Safari's toolbar.</span></li>
          <li><Plus size={18} /><span>Choose <b>Add to Home Screen</b>.</span></li>
          <li><Download size={18} /><span>Tap <b>Add</b>. The Nordonia icon appears on your home screen.</span></li>
        </ol>
        <p>If you don't see Add to Home Screen, open this page in Safari first.</p>
      </div>
    </div>
  );
}
