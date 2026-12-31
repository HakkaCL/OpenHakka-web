import type { AnchorHTMLAttributes, MouseEvent } from "react";

export interface AppLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  to: string;
  onNavigate: (path: string) => void;
}

/**
 * Real anchor link that preserves Cmd/Ctrl-click, middle-click, right-click
 * copy-link, and hover URL previews while routing unmodified primary clicks
 * through client-side SPA navigation.
 */
export function AppLink({ to, onNavigate, onClick, target, ...rest }: AppLinkProps) {
  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      (target && target !== "_self")
    ) {
      return;
    }
    e.preventDefault();
    onNavigate(to);
  };

  return <a href={to} target={target} onClick={handleClick} {...rest} />;
}
