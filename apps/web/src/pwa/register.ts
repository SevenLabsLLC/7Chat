/** Register the production shell worker. It does not subscribe to push, cache API responses, or store message text. */
export function registerShellWorker(): void {
  if (!import.meta.env.PROD) return;
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js");
  });
}
