import {
  createContext,
  createElement,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute("inert") && el.offsetParent !== null,
  );
}

export function useDialogFocus(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  options?: { trapFocus?: boolean; closeOnEscape?: boolean },
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const trapFocus = options?.trapFocus ?? true;
  const closeOnEscape = options?.closeOnEscape ?? true;

  useEffect(() => {
    if (!open) return;
    const prevActive =
      typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;

    const raf = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      if (container.contains(document.activeElement)) return;
      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        if (!container.hasAttribute("tabindex")) {
          container.setAttribute("tabindex", "-1");
        }
        container.focus();
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && closeOnEscape) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && trapFocus) {
        const container = containerRef.current;
        if (!container) return;
        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
          e.preventDefault();
          container.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const current = document.activeElement as HTMLElement | null;
        if (e.shiftKey) {
          if (!current || !container.contains(current) || current === first) {
            e.preventDefault();
            last.focus();
          }
        } else if (!current || !container.contains(current) || current === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown, true);
      if (prevActive && prevActive.isConnected) {
        window.requestAnimationFrame(() => {
          try {
            prevActive.focus();
          } catch {
            // ignore focus restoration failure
          }
        });
      }
    };
  }, [open, containerRef, trapFocus, closeOnEscape]);
}

type AnnounceFn = (message: string) => void;

export const LiveAnnouncerContext = createContext<AnnounceFn>(() => {});

export function LiveAnnouncerProvider({ children }: { children: ReactNode }) {
  const [announcement, setAnnouncement] = useState("");
  const timerRef = useRef<number | null>(null);

  const announce = useCallback((message: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setAnnouncement("");
    timerRef.current = window.setTimeout(() => {
      setAnnouncement(message);
      timerRef.current = null;
    }, 16);
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  return createElement(
    LiveAnnouncerContext.Provider,
    { value: announce },
    createElement(
      Fragment,
      null,
      children,
      createElement(
        "div",
        {
          role: "status",
          "aria-live": "polite",
          "aria-atomic": "true",
          className: "sr-only",
        },
        announcement,
      ),
    ),
  );
}

export function useAnnounce(): AnnounceFn {
  return useContext(LiveAnnouncerContext);
}
