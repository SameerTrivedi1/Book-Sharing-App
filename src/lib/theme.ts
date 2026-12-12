export type Theme = "light" | "dark";
export const THEME_STORAGE_KEY = "theme";

/**
 * Runs in the browser before the page appears, so there is no white flash
 * for someone who chose dark. Uses the saved choice, else the phone's setting.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.classList.toggle("dark",t==="dark")}catch(e){}})()`;
