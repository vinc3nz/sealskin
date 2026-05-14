(function initializeMobileLauncherRoute() {
  const ENTRY_PAGE = "popup.html";
  const PHONE_PAGE = "popup-phone.html";
  const TABLET_PAGE = "popup-tablet.html";
  const TABLET_MIN_SIDE = 700;
  const LARGE_WIDTH = 1024;

  function getCurrentPage() {
    const pathname = window.location.pathname || "";
    return pathname.split("/").pop() || ENTRY_PAGE;
  }

  function isTabletLikeScreen() {
    const width = window.innerWidth || 0;
    const height = window.innerHeight || 0;
    const smallestSide = Math.min(width, height);
    return smallestSide >= TABLET_MIN_SIDE || width >= LARGE_WIDTH;
  }

  function getLauncherPage() {
    return isTabletLikeScreen() ? TABLET_PAGE : PHONE_PAGE;
  }

  function routeIfNeeded() {
    const currentPage = getCurrentPage();
    const targetPage = getLauncherPage();

    if (currentPage === ENTRY_PAGE || currentPage === PHONE_PAGE || currentPage === TABLET_PAGE) {
      if (currentPage !== targetPage) {
        window.location.replace(`${targetPage}${window.location.search}${window.location.hash}`);
        return true;
      }
    }

    return false;
  }

  window.SealSkinMobileLauncher = {
    ENTRY_PAGE,
    PHONE_PAGE,
    TABLET_PAGE,
    getLauncherPage,
    isTabletLikeScreen,
    routeIfNeeded
  };

  const currentScript = document.currentScript;
  if (currentScript && currentScript.dataset.autoroute === "true") {
    routeIfNeeded();
  }
})();
