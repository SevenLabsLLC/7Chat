/* Apply the saved theme class before the bundle loads. Accent contrast is applied by the app. */
(function () {
  var key = "7chat-theme";
  var names = { system: 1, dark: 1, light: 1, amoled: 1, neon: 1, contrast: 1 };
  var pref = "dark";
  try {
    var stored = localStorage.getItem(key);
    if (names[stored]) pref = stored;
  } catch (error) {
    pref = "dark";
  }
  var systemDark = false;
  try {
    systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch (error) {
    systemDark = true;
  }
  var theme = pref === "system" ? (systemDark ? "dark" : "light") : pref;
  var root = document.documentElement;
  root.classList.remove("dark", "light", "theme-light", "theme-amoled", "theme-neon", "theme-contrast");
  root.classList.add(theme === "dark" ? "dark" : "theme-" + theme);
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-theme-preference", pref);
})();
