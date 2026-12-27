(() => {
  try {
    const root = document.documentElement;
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
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;

    const rawA11y =
      localStorage.getItem('atd_accessibility_preferences_boot') ||
      localStorage.getItem('atd_accessibility_preferences');
    let parsed = null;
    if (rawA11y) {
      try {
        const candidate = JSON.parse(rawA11y);
        if (
          candidate &&
          typeof candidate === 'object' &&
          !Array.isArray(candidate)
        ) {
          parsed = candidate;
        }
      } catch {}
    }

    const fontScale =
      parsed &&
      (parsed.fontScale === 'sm' ||
        parsed.fontScale === 'md' ||
        parsed.fontScale === 'lg' ||
        parsed.fontScale === 'xl')
        ? parsed.fontScale
        : 'md';
    root.dataset.fontScale = fontScale;

    const fontFamily =
      parsed &&
      (parsed.fontFamily === 'default' || parsed.fontFamily === 'system')
        ? parsed.fontFamily
        : 'default';
    root.dataset.fontFamily = fontFamily;

    const contrastMode =
      parsed &&
      (parsed.contrastMode === 'system' ||
        parsed.contrastMode === 'high' ||
        parsed.contrastMode === 'normal')
        ? parsed.contrastMode
        : 'system';
    const prefersMoreContrast = Boolean(
      window.matchMedia?.('(prefers-contrast: more)').matches,
    );
    const effectiveHighContrast =
      contrastMode === 'high' ||
      (contrastMode === 'system' && prefersMoreContrast);
    if (effectiveHighContrast) {
      root.dataset.contrast = 'high';
    } else {
      delete root.dataset.contrast;
    }

    const reduceMotion =
      parsed &&
      (parsed.reduceMotion === 'system' ||
        parsed.reduceMotion === 'on' ||
        parsed.reduceMotion === 'off')
        ? parsed.reduceMotion
        : 'system';
    const prefersReducedMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    );
    const effectiveReduceMotion =
      reduceMotion === 'on' ||
      (reduceMotion === 'system' && prefersReducedMotion);
    root.dataset.reduceMotion = effectiveReduceMotion ? 'true' : 'false';
  } catch {}
})();
