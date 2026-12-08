export const SIDEBAR_STORAGE_KEY = "sidebar";

/**
 * Runs before first paint: restores a collapsed desktop sidebar, so it does
 * not flash open and then close.
 */
export const sidebarScript = `(function(){try{if(localStorage.getItem("${SIDEBAR_STORAGE_KEY}")==="collapsed")document.documentElement.dataset.sidebar="collapsed"}catch(e){}})()`;
