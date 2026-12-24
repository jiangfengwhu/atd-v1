(() => {
  try {
    const saved = localStorage.getItem('dev-community-theme');
    const prefersDark = Boolean(
      window.matchMedia?.('(prefers-color-scheme: dark)').matches,
    );
    const resolved =
      saved === 'dark' || saved === 'light'
        ? saved
        : prefersDark
          ? 'dark'
          : 'light';
    if (resolved === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  } catch {}
})();
