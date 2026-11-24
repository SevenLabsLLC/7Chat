# @7chat/web

Vite, React, TypeScript, Tailwind, and a small shadcn-style component set. TanStack Query loads the session. Zustand keeps theme, nav drawer state, and the signed-in user after that query settles.

The dev server proxies `/api` to the API so the session cookie stays on the web origin.
