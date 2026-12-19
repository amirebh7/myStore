# Shared UI kit

Reusable, brand-token-based primitives for the Next.js app. Components follow the local/shadcn-style approach: styling and variants stay in this repository, while Radix Dialog provides focus trapping, Escape handling, screen-reader semantics, and portal behavior.

## Available components

- `Button` — `primary`, `secondary`, `outline`, `ghost`, `destructive`, `link` variants; `default`, `sm`, `lg`, `icon` sizes.
- `Input`, `Textarea`, `Label` — form controls with consistent focus, disabled, and placeholder states.
- `Card` — `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, and `CardFooter` composition.
- `Badge` — primary, secondary, success, warning, danger, and outline status styles.
- `Alert` — default, success, warning, and destructive feedback styles.
- `Dialog` — accessible modal primitives (`DialogContent` includes a localized close button).
- `Skeleton` — loading placeholder.

Import directly from a component path for client/server boundary clarity, for example:

```tsx
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
```

Use `className` to make small layout adjustments; use brand variables and existing semantic tokens rather than adding one-off palette values. Dialogs need a `DialogTitle` and `DialogDescription` for accessible naming and context. Components do not impose form state or business behavior.
