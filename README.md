# OpenPhone Inbox

A vanilla TypeScript messaging/inbox UI with virtualized message list, infinite scroll, and full accessibility support.

## Features

- **Virtualized message list** - Renders only visible messages (handles 8000+ messages)
- **Infinite scroll** - Load older messages on demand
- **Pull-to-refresh** - Mobile touch gesture support
- **Date grouping** - Automatic "Today", "Yesterday", date separators
- **Full keyboard navigation** - Tab, arrows, Cmd/Ctrl+K search
- **Screen reader support** - ARIA roles, live regions, semantic HTML
- **Dark mode** - Automatic via `prefers-color-scheme`
- **High contrast mode** - Automatic via `prefers-contrast`
- **Reduced motion** - Respects `prefers-reduced-motion`
- **Responsive** - Sidebar slide-in on mobile/tablet
- **TypeScript** - Strict type checking
- **Vite** - Fast dev server, optimized production build

## Quick Start

```bash
# Install dependencies (requires Node.js 18+)
npm install

# Development server with hot reload
npm run dev

# Production build
npm run build

# Preview production build
npm run preview
```

## Project Structure

```
├── index.html          # Main HTML entry point
├── styles.css          # All styles (CSS custom properties, responsive, dark mode)
├── src/
│   └── main.ts         # TypeScript application logic
├── public/
│   └── favicon.svg     # App icon
├── package.json        # npm configuration
├── tsconfig.json       # TypeScript configuration
└── vite.config.ts      # Vite configuration
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server on port 3000 |
| `npm run build` | Type-check + production build to `dist/` |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Run ESLint (if configured) |

## Architecture

### Virtualization
- Messages rendered via `ResizeObserver` + binary search offset mapping
- Overscan buffer (8 items) prevents flicker during scroll
- Height caching avoids re-measurement
- Date dividers injected during render pass

### Accessibility
- Skip link for main content
- ARIA roles: `main`, `navigation`, `complementary`, `region`, `listbox`, `option`, `log`, `separator`
- Live regions for toasts and loading states
- Focus-visible outlines for keyboard users
- Semantic form labels and descriptions

### Responsive Breakpoints
- **≥1240px**: 4-panel layout (rail, inbox, thread, details)
- **900-1240px**: 3-panel (rail, thread, details) - inbox hidden
- **600-900px**: 3-panel with slide-in inbox sidebar
- **<600px**: 2-panel (rail + thread), inbox/details hidden

## Customization

### Colors (CSS Custom Properties)
```css
:root {
  --purple: #6254d9;        /* Primary brand color */
  --purple-dark: #5244c6;   /* Hover states */
  --purple-light: #f0efff;  /* Backgrounds */
  --ink: #20233a;           /* Text color */
  --surface: #fff;          /* Panel backgrounds */
  --canvas: #f6f7fb;        /* Page background */
  --line: #ececf2;          /* Borders/dividers */
}
```

### Adding Real Backend
Replace `demoSource` in `src/main.ts` with your API client:

```typescript
const apiSource = {
  async loadLatest(limit: number) {
    const res = await fetch(`/api/messages/latest?limit=${limit}`);
    return res.json();
  },
  async loadBefore(cursor: number, limit: number) {
    const res = await fetch(`/api/messages/before?cursor=${cursor}&limit=${limit}`);
    return res.json();
  },
};
```

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 15+
- Uses modern APIs: `ResizeObserver`, `IntersectionObserver`, `Intl.DateTimeFormat`, CSS custom properties

## License

MIT
