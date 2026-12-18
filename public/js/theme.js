// Runs before the page is drawn so the chosen theme shows without a flash.
(function () {
  try {
    var theme = localStorage.getItem('ls.theme');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch (e) {
    /* storage is blocked; follow the system theme */
  }
})();
