// Applies the saved theme and language before the app loads, so there is no flash of the default look.
// (A separate file because the Content-Security-Policy does not allow inline scripts.)
(function () {
  try {
    var root = document.documentElement;
    var theme = localStorage.getItem("db-backup-local:theme");
    var lang = localStorage.getItem("db-backup-local:language");
    if (theme === "purple") theme = "aurora"; // the previous default look is now Aurora
    if (theme === "midnight" || theme === "white" || theme === "aurora") {
      root.setAttribute("data-theme", theme);
      root.classList.toggle("dark", theme !== "white");
      root.style.colorScheme = theme === "white" ? "light" : "dark";
    }
    if (lang === "ar" || lang === "hi" || lang === "en") {
      root.lang = lang;
      root.dir = lang === "ar" ? "rtl" : "ltr";
    }
  } catch (e) {
    /* storage unavailable */
  }
})();
