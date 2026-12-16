/** Registers the service worker that makes the game and the leaderboard work offline. */
export function registerOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Without a worker the game still runs online, so a failure is not shown to the visitor.
    });
  });
}
