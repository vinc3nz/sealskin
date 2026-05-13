if (window.SealSkinDesktop || (window.parent && window.parent.SealSkinDesktop)) {
  window.SealSkinDesktop = true;
  window.chrome = window.chrome || {};

  const getAppFrame = () => document.getElementById("app-frame") || (window.parent ? window.parent.document.getElementById("app-frame") : null);
  const getTabUrl = (id) => localStorage.getItem(`sealskin_tab_${id}`);
  const setTabUrl = (id, url) => localStorage.setItem(`sealskin_tab_${id}`, url);
  const removeTabUrl = (id) => localStorage.removeItem(`sealskin_tab_${id}`);

  const mockListener = {
    addListener: () => {},
    removeListener: () => {},
    hasListener: () => false
  };

  const mockAsync = (defaultReturn = {}) => {
    return (arg1, arg2, cb) => {
      const callback = typeof arg1 === "function" ? arg1 : (typeof arg2 === "function" ? arg2 : cb);
      if (callback) {
        callback(defaultReturn);
      }
      return Promise.resolve(defaultReturn);
    };
  };

  window.chrome.runtime = {
    id: "sealskin-desktop",
    lastError: null,
    getURL: (filePath) => filePath,
    getManifest: () => ({ version: "1.0.0", manifest_version: 3 }),
    sendMessage: (message, options, callback) => {
      const cb = typeof options === "function" ? options : callback;

      let handler = window.handleMessage;
      if (!handler && window.parent && window.parent.handleMessage) {
        handler = window.parent.handleMessage;
      }

      if (handler) {
        const sender = { id: "desktop-shell", url: window.location.href };
        handler(message, sender, (response) => {
          const parentChrome = window.parent && window.parent.chrome;
          if (window.chrome.runtime.lastError || (parentChrome && parentChrome.runtime.lastError)) {
            if (cb) {
              cb();
            }
            return;
          }

          const safeResponse = response || { success: false, error: "No response from background" };
          if (cb) {
            cb(safeResponse);
          }
        });
        return;
      }

      const error = { message: "Background script not listening" };
      window.chrome.runtime.lastError = error;
      if (window.parent && window.parent.chrome) {
        window.parent.chrome.runtime.lastError = error;
      }
      if (cb) {
        cb();
      }
      window.chrome.runtime.lastError = null;
      if (window.parent && window.parent.chrome) {
        window.parent.chrome.runtime.lastError = null;
      }
    },
    openOptionsPage: () => {
      const appFrame = getAppFrame();
      if (appFrame) {
        appFrame.src = "options.html";
        return;
      }
      window.location.href = "options.html";
    },
    reload: () => window.location.reload(),
    connect: () => ({
      onMessage: mockListener,
      postMessage: () => {},
      disconnect: () => {}
    }),
    onMessage: {
      addListener: (cb) => {
        window.handleMessage = cb;
      },
      removeListener: () => {
        window.handleMessage = null;
      },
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
      if (appFrame) {
        appFrame.src = "popup.html";
      }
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

  const safeParse = (value) => {
    try {
      return JSON.parse(value);
    } catch (_error) {
      return value;
    }
  };

  window.addEventListener("storage", (event) => {
    if (event.storageArea === localStorage && event.key) {
      const changes = {
        [event.key]: {
          oldValue: event.oldValue ? safeParse(event.oldValue) : undefined,
          newValue: event.newValue ? safeParse(event.newValue) : undefined
        }
      };
      storageListeners.forEach((listener) => listener(changes, "local"));
    }
  });

  const storageArea = {
    get: (keys, cb) => {
      let result = {};
      if (keys === null) {
        result = { ...localStorage };
        Object.keys(result).forEach((key) => {
          result[key] = safeParse(result[key]);
        });
      } else {
        const normalizedKeys = Array.isArray(keys) ? keys : [keys];
        normalizedKeys.forEach((key) => {
          result[key] = safeParse(localStorage.getItem(key));
        });
      }
      if (cb) {
        cb(result);
      }
      return Promise.resolve(result);
    },
    set: (items, cb) => {
      const changes = {};
      Object.entries(items).forEach(([key, value]) => {
        const oldValueRaw = localStorage.getItem(key);
        changes[key] = {
          oldValue: oldValueRaw ? safeParse(oldValueRaw) : undefined,
          newValue: value
        };
        localStorage.setItem(key, JSON.stringify(value));
      });
      storageListeners.forEach((listener) => listener(changes, "local"));
      if (cb) {
        cb();
      }
      return Promise.resolve();
    },
    remove: (keys, cb) => {
      const normalizedKeys = Array.isArray(keys) ? keys : [keys];
      const changes = {};
      normalizedKeys.forEach((key) => {
        const oldValueRaw = localStorage.getItem(key);
        if (oldValueRaw !== null) {
          changes[key] = {
            oldValue: safeParse(oldValueRaw),
            newValue: undefined
          };
        }
        localStorage.removeItem(key);
      });
      if (Object.keys(changes).length > 0) {
        storageListeners.forEach((listener) => listener(changes, "local"));
      }
      if (cb) {
        cb();
      }
      return Promise.resolve();
    },
    clear: (cb) => {
      localStorage.clear();
      if (cb) {
        cb();
      }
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
    query: mockAsync([{ id: 1, url: window.location.href }]),
    create: async (props) => {
      const url = props.url || "";
      const isExternal = /^[a-z]+:\/\//i.test(url) && !url.startsWith("file://");

      if (!isExternal) {
        const appFrame = getAppFrame();
        if (appFrame) {
          appFrame.src = url;
          return { id: 2, windowId: 1, url };
        }
      }

      const createdWindow = await window.electronDesktop.createSessionWindow({
        url,
        title: props.title || "SealSkin Session",
        iconDataUrl: props.appLogo || null,
        sessionId: props.sessionId || null
      });

      setTabUrl(createdWindow.id, url);
      return createdWindow;
    },
    update: async (id, props) => {
      if (props.url) {
        const createdWindow = await window.electronDesktop.createSessionWindow({
          url: props.url,
          title: props.title || "SealSkin Session",
          iconDataUrl: props.appLogo || null,
          sessionId: props.sessionId || null
        });
        setTabUrl(createdWindow.id, props.url);
        return createdWindow;
      }

      const wasFocused = await window.electronDesktop.focusWindow(id);
      if (!wasFocused) {
        throw new Error(`Window ${id} could not be focused`);
      }
      return { id, windowId: id };
    },
    remove: async (id, cb) => {
      removeTabUrl(id);
      await window.electronDesktop.closeWindow(id);
      if (cb) {
        cb();
      }
      return Promise.resolve();
    },
    getCurrent: mockAsync({ id: 1 }),
    sendMessage: (_tabId, _msg, cb) => {
      if (cb) {
        cb();
      }
    },
    onUpdated: mockListener,
    onActivated: mockListener,
    onCreated: mockListener,
    onRemoved: mockListener,
    onSelectionChanged: mockListener
  };

  window.chrome.windows = {
    getAll: mockAsync([]),
    getCurrent: mockAsync({ id: 1 }),
    create: mockAsync({}),
    update: async (windowId, info) => {
      if (info && info.focused) {
        await window.electronDesktop.focusWindow(windowId);
      }
      return { id: windowId };
    },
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
  window.chrome.i18n = { getUILanguage: () => navigator.language || "en-US", getMessage: (message) => message };
  window.chrome.extension = { getURL: (filePath) => filePath, getBackgroundPage: () => window.parent || window };
  window.chrome.management = { getAll: mockAsync([]) };
  window.chrome.idle = { queryState: mockAsync("active"), onStateChanged: mockListener };
  window.chrome.notifications = { create: mockAsync(), clear: mockAsync(), onClicked: mockListener };
}
