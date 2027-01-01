import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import {
  CONTRIBUTION_SUBMITTED_EVENT,
  parseContributionReturnUrl,
} from "../engine/contributionHandoff";
import { recordSubmittedContribution } from "../engine/userStorage";

interface NativePrintPlugin {
  print(options: { jobName?: string }): Promise<void>;
}

const NativePrint = registerPlugin<NativePrintPlugin>("NativePrint");

let installed = false;

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

function downloadInBrowser(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Firefox needs the object URL to remain valid until the navigation starts.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return window.btoa(binary);
}

/**
 * Download a generated file on the web, or write it to the app cache and hand
 * it to Android's system share sheet. Native WebViews ignore anchor downloads.
 */
export async function exportBlob(
  data: BlobPart,
  filename: string,
  mime: string,
  shareTitle = filename,
): Promise<boolean> {
  const blob = new Blob([data], { type: mime });

  if (!isNativeApp()) {
    downloadInBrowser(blob, filename);
    return true;
  }

  const result = await Filesystem.writeFile({
    path: `openhakka-exports/${filename}`,
    data: await blobToBase64(blob),
    directory: Directory.Cache,
    recursive: true,
  });

  try {
    await Share.share({
      title: shareTitle,
      dialogTitle: "OpenHakka",
      files: [result.uri],
    });
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/cancel/i.test(message)) return false;
    throw error;
  }
}

/**
 * Use Android's print framework for the current WebView so the existing print
 * stylesheet can produce a real PDF via "Save as PDF". Falls back to the
 * browser print dialog on the web.
 */
export async function printPage(jobName: string): Promise<void> {
  if (!isNativeApp()) {
    window.print();
    return;
  }
  await NativePrint.print({ jobName });
}

export async function openExternalUrl(url: string): Promise<void> {
  await Browser.open({ url });
}

function hasOpenDialog(): boolean {
  return document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

let lastIncomingUrl = "";
let lastIncomingAt = 0;

function handleIncomingAppUrl(rawUrl: string): void {
  const now = Date.now();
  if (rawUrl === lastIncomingUrl && now - lastIncomingAt < 1500) return;
  lastIncomingUrl = rawUrl;
  lastIncomingAt = now;

  const submission = parseContributionReturnUrl(rawUrl);
  if (submission) {
    recordSubmittedContribution(submission);
    window.dispatchEvent(
      new CustomEvent(CONTRIBUTION_SUBMITTED_EVENT, { detail: submission }),
    );
    return;
  }

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return;
  }
  if (
    url.protocol !== "https:" ||
    (url.hostname !== "openhakka.com" && url.hostname !== "www.openhakka.com") ||
    !(url.pathname.startsWith("/word/") || url.pathname.startsWith("/char/"))
  ) {
    return;
  }

  window.history.pushState({}, "", `${url.pathname}${url.search}${url.hash}`);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function installNativeShell(): void {
  if (installed || !isNativeApp()) return;
  installed = true;

  // Renderer-side window.open / target="_blank" is unreliable in Android
  // WebView. Route external links through a Custom Tab instead.
  document.addEventListener(
    "click",
    (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;
      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      let url: URL;
      try {
        url = new URL(rawHref, window.location.href);
      } catch {
        return;
      }
      if (url.protocol !== "https:" && url.protocol !== "http:") return;
      if (url.origin === window.location.origin && anchor.target !== "_blank") return;

      event.preventDefault();
      void openExternalUrl(url.href).catch((error: unknown) => {
        console.error("Unable to open external URL", error);
      });
    },
    true,
  );

  // The App plugin consumes Android's back gesture. Close a modal first, then
  // walk WebView history, and finally leave the app from the root screen.
  void App.addListener("backButton", ({ canGoBack }) => {
    if (hasOpenDialog()) {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }),
      );
      return;
    }
    if (canGoBack) {
      window.history.back();
      return;
    }
    void App.exitApp();
  });

  void App.addListener("appUrlOpen", ({ url }) => {
    handleIncomingAppUrl(url);
  });
  // On a cold start the initial ACTION_VIEW intent is exposed through
  // getLaunchUrl (and may also arrive via appUrlOpen on some devices).
  void App.getLaunchUrl()
    .then((result) => {
      if (result?.url) handleIncomingAppUrl(result.url);
    })
    .catch(() => {
      // No launch URL is normal for a launcher-icon start.
    });

  const syncSystemBars = () => {
    const dark = document.documentElement.classList.contains("dark");
    void SystemBars.setStyle({
      style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
    }).catch(() => {
      // Older WebViews or unsupported devices can ignore bar style changes.
    });
  };
  syncSystemBars();
  new MutationObserver(syncSystemBars).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
}

export { installNativeShell };
