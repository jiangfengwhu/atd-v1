/** @type {import('tailwindcss').Config} */
const withOpacity = (variable) => `rgb(var(${variable}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: ['./client/index.html', './client/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          'system-ui',
          'sans-serif',
        ],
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
          bg: withOpacity('--status-info-bg'),
          fg: withOpacity('--status-info-fg'),
          border: withOpacity('--status-info-border'),
        },
        success: {
          DEFAULT: withOpacity('--status-success'),
          bg: withOpacity('--status-success-bg'),
          fg: withOpacity('--status-success-fg'),
          border: withOpacity('--status-success-border'),
        },
        warning: {
          DEFAULT: withOpacity('--status-warning'),
          bg: withOpacity('--status-warning-bg'),
          fg: withOpacity('--status-warning-fg'),
          border: withOpacity('--status-warning-border'),
        },
        danger: {
          DEFAULT: withOpacity('--status-danger'),
          bg: withOpacity('--status-danger-bg'),
          fg: withOpacity('--status-danger-fg'),
          border: withOpacity('--status-danger-border'),
        },
        mention: {
          DEFAULT: withOpacity('--status-mention'),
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
