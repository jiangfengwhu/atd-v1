/** @type {import('tailwindcss').Config} */
const withOpacity = (variable) => `rgb(var(${variable}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: ['./client/index.html', './client/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-family-sans)', 'system-ui', 'sans-serif'],
      },
      colors: {
        canvas: withOpacity('--bg-canvas'),
        surface: {
          DEFAULT: withOpacity('--bg-surface'),
          subtle: withOpacity('--bg-surface-subtle'),
          muted: withOpacity('--bg-surface-muted'),
          elevated: withOpacity('--bg-surface-elevated'),
        },
        ink: {
          primary: withOpacity('--text-primary'),
          secondary: withOpacity('--text-secondary'),
          muted: withOpacity('--text-muted'),
        },
        line: {
          subtle: withOpacity('--border-subtle'),
          strong: withOpacity('--border-strong'),
        },
        accent: {
          DEFAULT: withOpacity('--accent-primary'),
          hover: withOpacity('--accent-primary-hover'),
          foreground: withOpacity('--accent-foreground'),
          text: withOpacity('--accent-text'),
          soft: withOpacity('--accent-soft'),
        },
        info: {
          DEFAULT: withOpacity('--status-info'),
          foreground: withOpacity('--status-info-foreground'),
          bg: withOpacity('--status-info-bg'),
          fg: withOpacity('--status-info-fg'),
          border: withOpacity('--status-info-border'),
        },
        success: {
          DEFAULT: withOpacity('--status-success'),
          foreground: withOpacity('--status-success-foreground'),
          bg: withOpacity('--status-success-bg'),
          fg: withOpacity('--status-success-fg'),
          border: withOpacity('--status-success-border'),
        },
        warning: {
          DEFAULT: withOpacity('--status-warning'),
          foreground: withOpacity('--status-warning-foreground'),
          bg: withOpacity('--status-warning-bg'),
          fg: withOpacity('--status-warning-fg'),
          border: withOpacity('--status-warning-border'),
        },
        danger: {
          DEFAULT: withOpacity('--status-danger'),
          foreground: withOpacity('--status-danger-foreground'),
          bg: withOpacity('--status-danger-bg'),
          fg: withOpacity('--status-danger-fg'),
          border: withOpacity('--status-danger-border'),
        },
        mention: {
          DEFAULT: withOpacity('--status-mention'),
          foreground: withOpacity('--status-mention-foreground'),
          bg: withOpacity('--status-mention-bg'),
          fg: withOpacity('--status-mention-fg'),
          border: withOpacity('--status-mention-border'),
        },
      },
      boxShadow: {
        soft: '0 8px 24px rgba(15, 23, 42, 0.06)',
        card: '0 1px 3px rgba(15, 23, 42, 0.04)',
      },
    },
  },
  plugins: [],
};
