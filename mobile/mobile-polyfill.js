if (window.Capacitor || /Apple/.test(navigator.userAgent)) {
  if (!window.Capacitor) window.Capacitor = {};
  window.chrome = window.chrome || {};
  document.documentElement.classList.add('capacitor-shell');
  document.addEventListener('DOMContentLoaded', () => {
    if (document.body) {
      document.body.classList.add('capacitor-shell');
    }
  });

  const getTabUrl = (id) => localStorage.getItem(`sealskin_tab_${id}`);
  const setTabUrl = (id, url) => localStorage.setItem(`sealskin_tab_${id}`, url);
  const removeTabUrl = (id) => localStorage.removeItem(`sealskin_tab_${id}`);
  const getLauncherEntry = () => 'popup.html';
  const getAppFrame = () => document.getElementById('app-frame') || (window.parent ? window.parent.document.getElementById('app-frame') : null);
  const isTabletLikeScreen = () => {
    const width = window.innerWidth || 0;
    const height = window.innerHeight || 0;
    const smallestSide = Math.min(width, height);
    return smallestSide >= 700 || width >= 1024;
  };
  const isExternalUrl = (url) => /^[a-z]+:\/\//i.test(url) && !url.startsWith('file://') && !url.startsWith('capacitor://') && !url.startsWith('http://localhost');
  const normalizeEmbeddedUrl = (url) => {
    if (!/^https?:\/\//i.test(url)) {
      return url;
    }

    try {
      const parsedUrl = new URL(url);
      if (parsedUrl.searchParams.get('embedded') !== 'true') {
        parsedUrl.searchParams.set('embedded', 'true');
      }
      return parsedUrl.toString();
    } catch (_error) {
      return url;
    }
  };
  const getPersistentSessionUrl = (url) => {
    if (!/^https?:\/\//i.test(url)) {
      return url;
    }

    try {
      const parsedUrl = new URL(url);
      parsedUrl.searchParams.delete('access_token');
      if (parsedUrl.searchParams.get('embedded') !== 'true') {
        parsedUrl.searchParams.set('embedded', 'true');
      }
      return parsedUrl.toString();
    } catch (_error) {
      return url;
    }
  };
  const loadUrlInAppFrame = (url) => {
    const appFrame = getAppFrame();
    if (!appFrame) {
      return false;
    }

    appFrame.src = url;
    appFrame.dataset.currentUrl = url;
    return true;
  };

  window.SealSkinMobile = {
    launcherEntry: getLauncherEntry,
    launcherPages: ['popup.html', 'popup-phone.html', 'popup-tablet.html'],
    getLauncherPage: () => isTabletLikeScreen() ? 'popup-tablet.html' : 'popup-phone.html',
    isTabletLikeScreen,
    opensSessionsInApp: true
  };

  const mockListener = {
    addListener: () => {},
    removeListener: () => {},
    hasListener: () => false
  };

  const mockAsync = (defaultReturn = {}) => {
    return (arg1, arg2, cb) => {
      const callback = typeof arg1 === 'function' ? arg1 : (typeof arg2 === 'function' ? arg2 : cb);
      if (callback) callback(defaultReturn);
      return Promise.resolve(defaultReturn);
    };
  };

  window.chrome.runtime = {
    id: 'sealskin-mobile',
    lastError: null,
    getURL: (path) => path,
    getManifest: () => ({ version: '1.0.0', manifest_version: 3 }),
    
    sendMessage: (message, options, callback) => {
      const cb = typeof options === 'function' ? options : callback;
      
      let handler = window.handleMessage;
      
      if (!handler && window.parent && window.parent.handleMessage) {
        handler = window.parent.handleMessage;
      }

      if (handler) {
        const sender = { id: 'mobile-shell', url: window.location.href };
        
        handler(message, sender, (response) => {
           if (window.chrome.runtime.lastError || (window.parent.chrome && window.parent.chrome.runtime.lastError)) {
               if (cb) cb(); 
               return;
           }
           const safeResponse = response || { success: false, error: "No response from background" };
           if (cb) cb(safeResponse);
        });
      } else {
        console.error("Polyfill: No background listener found in current window or parent.");
        const err = { message: "Background script not listening" };
        window.chrome.runtime.lastError = err;
        if(window.parent && window.parent.chrome) window.parent.chrome.runtime.lastError = err;
        
        if (cb) cb();
        
        window.chrome.runtime.lastError = null;
        if(window.parent && window.parent.chrome) window.parent.chrome.runtime.lastError = null;
      }
    },

    openOptionsPage: () => {
      const appFrame = getAppFrame();
      if (appFrame) appFrame.src = 'options.html';
    },
    reload: () => { window.location.reload(); },
    connect: () => ({
      onMessage: mockListener,
      postMessage: () => {},
      disconnect: () => {}
    }),
    onMessage: {
      addListener: (cb) => { window.handleMessage = cb; },
      removeListener: () => { window.handleMessage = null; },
      hasListener: () => !!window.handleMessage
    },
    onInstalled: mockListener,
    onStartup: mockListener,
    onSuspend: mockListener,
    onConnect: mockListener
  };

  const actionMock = {
    openPopup: () => {
        const appFrame = getAppFrame();
        if (appFrame) appFrame.src = getLauncherEntry();
    },
    setBadgeText: () => {},
    setTitle: () => {},
    setIcon: () => {},
    enable: () => {},
    disable: () => {},
    onClicked: mockListener
  };
  window.chrome.action = actionMock;
  window.chrome.browserAction = actionMock;

  const storageListeners = new Set();
  
  const safeParse = (val) => {
    try {
      return JSON.parse(val);
    } catch (e) {
      return val;
    }
  };

  window.addEventListener('storage', (e) => {
    if (e.storageArea === localStorage && e.key) {
      const changes = {
        [e.key]: {
          oldValue: e.oldValue ? safeParse(e.oldValue) : undefined,
          newValue: e.newValue ? safeParse(e.newValue) : undefined
        }
      };
      storageListeners.forEach(cb => cb(changes, 'local'));
    }
  });
  const storageArea = {
    get: (keys, cb) => {
      let res = {};
      if (keys === null) {
        res = {...localStorage};
        Object.keys(res).forEach(k => {
            try { res[k] = JSON.parse(res[k]); } catch(e) {}
        });
      } else {
        const k = Array.isArray(keys) ? keys : [keys];
        k.forEach(key => {
          const val = localStorage.getItem(key);
          try { res[key] = JSON.parse(val); } catch(e) { res[key] = val; }
        });
      }
      if (cb) cb(res);
      return Promise.resolve(res);
    },
    set: (items, cb) => {
      const changes = {};
      for (const k in items) {
        const oldValueStr = localStorage.getItem(k);
        const oldValue = oldValueStr ? JSON.parse(oldValueStr) : undefined;
        localStorage.setItem(k, JSON.stringify(items[k]));
        changes[k] = { oldValue, newValue: items[k] };
      }
      storageListeners.forEach(listener => listener(changes, 'local'));
      if (cb) cb();
      return Promise.resolve();
    },
    remove: (keys, cb) => {
      const k = Array.isArray(keys) ? keys : [keys];
      const changes = {};
      k.forEach(key => {
        const oldValueStr = localStorage.getItem(key);
        if(oldValueStr) {
            changes[key] = { oldValue: JSON.parse(oldValueStr), newValue: undefined };
        }
        localStorage.removeItem(key);
      });
      if (Object.keys(changes).length > 0) {
          storageListeners.forEach(listener => listener(changes, 'local'));
      }
      if (cb) cb();
      return Promise.resolve();
    },
    clear: (cb) => {
      localStorage.clear();
      if (cb) cb();
      return Promise.resolve();
    }
  };
  window.chrome.storage = {
    local: storageArea,
    sync: storageArea,
    managed: storageArea,
    onChanged: {
      addListener: (cb) => storageListeners.add(cb),
      removeListener: (cb) => storageListeners.delete(cb),
      hasListener: (cb) => storageListeners.has(cb)
    }
  };

  window.chrome.tabs = {
    query: mockAsync([{id: 1, url: window.location.href}]),
    create: async (props) => {
      const url = props.url || '';
      const isExternal = isExternalUrl(url);

      if (!isExternal) {
          const appFrame = getAppFrame();
          if (appFrame) {
              appFrame.src = url;
              return {id: 2};
          }
      }

      const embeddedUrl = normalizeEmbeddedUrl(url);
      const persistentUrl = getPersistentSessionUrl(embeddedUrl);
      const tabId = Date.now();
      setTabUrl(tabId, persistentUrl);

      if (loadUrlInAppFrame(embeddedUrl)) {
          return {id: tabId, windowId: 1, url: embeddedUrl};
      }

      if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser) {
          await window.Capacitor.Plugins.Browser.open({ url: embeddedUrl });
      } else {
          window.open(embeddedUrl, '_system');
      }

      return {id: tabId};
    },
    update: async (id, props) => {
      if(props.url) {
          const embeddedUrl = normalizeEmbeddedUrl(props.url);
          const persistentUrl = getPersistentSessionUrl(embeddedUrl);
          setTabUrl(id, persistentUrl);

          if (loadUrlInAppFrame(embeddedUrl)) {
              return {id: id, windowId: 1, url: embeddedUrl};
          }

          if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser) {
              await window.Capacitor.Plugins.Browser.open({ url: embeddedUrl });
          } else {
              window.open(embeddedUrl, '_system');
          }
          return {};
      }

      const url = getTabUrl(id);
      if (url) {
          if (loadUrlInAppFrame(url)) {
              return {id: id, windowId: 1, url: url};
          }

          if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser) {
              await window.Capacitor.Plugins.Browser.open({ url: url });
          } else {
              window.open(url, '_system');
          }
          return {id: id, windowId: 1};
      }

      throw new Error("Tab URL not found in mobile storage");
    },
    remove: (id, cb) => {
      const url = getTabUrl(id);
      removeTabUrl(id);
      const appFrame = getAppFrame();
      if (appFrame && url && appFrame.src === url) {
          appFrame.src = getLauncherEntry();
      }
      if (cb) cb();
      return Promise.resolve();
    },
    getCurrent: mockAsync({id: 1}),
    sendMessage: (tabId, msg, cb) => { if(cb) cb(); },
    onUpdated: mockListener,
    onActivated: mockListener,
    onCreated: mockListener,
    onRemoved: mockListener,
    onSelectionChanged: mockListener
  };

  window.chrome.windows = {
    getAll: mockAsync([]),
    getCurrent: mockAsync({}),
    create: mockAsync({}),
    update: mockAsync({}),
    onFocusChanged: mockListener
  };

  window.chrome.webRequest = {
    onBeforeRequest: mockListener,
    onBeforeSendHeaders: mockListener,
    onSendHeaders: mockListener,
    onHeadersReceived: mockListener,
    onAuthRequired: mockListener,
    onResponseStarted: mockListener,
    onBeforeRedirect: mockListener,
    onCompleted: mockListener,
    onErrorOccurred: mockListener
  };

  window.chrome.webNavigation = {
    onBeforeNavigate: mockListener,
    onCommitted: mockListener,
    onDOMContentLoaded: mockListener,
    onCompleted: mockListener,
    onHistoryStateUpdated: mockListener
  };

  window.chrome.cookies = {
    get: mockAsync(null),
    getAll: mockAsync([]),
    set: mockAsync(null),
    remove: mockAsync(null),
    onChanged: mockListener
  };

  window.chrome.commands = { onCommand: mockListener };
  window.chrome.contextMenus = { create: () => {}, removeAll: () => {}, onClicked: mockListener };
  window.chrome.i18n = { getUILanguage: () => 'en-US', getMessage: (m) => m };
  window.chrome.extension = { getURL: (p) => p, getBackgroundPage: () => window.parent || window };
  window.chrome.management = { getAll: mockAsync([]) };
  window.chrome.idle = { queryState: mockAsync('active'), onStateChanged: mockListener };
  window.chrome.notifications = { create: mockAsync(), clear: mockAsync(), onClicked: mockListener };
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'mobile-overrides.css';
  document.head.appendChild(link);
  if (/Apple/.test(navigator.userAgent)) {
      const style = document.createElement('style');
      style.textContent = `
          .nav-link[data-tabname="AppLaboratory"] {
              display: none !important;
          }
      `;
      document.head.appendChild(style);
  }
}
