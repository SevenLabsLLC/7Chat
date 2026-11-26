# Page headers for the 7Chat web shell. Included from locations that serve the UI.
# script-src stays on this origin. style-src-attr allows the accent color and message-list position.
# img-src allows same-origin stored images and the http(s) avatar and banner URLs the API already accepts.
# worker-src blob: is for LiveKit media workers. This is not a script allowlist for other origins.
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header X-Frame-Options "DENY" always;
add_header Content-Security-Policy "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' blob:; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data: blob: http: https:; media-src 'self' blob:; connect-src 'self' ws: wss: http: https:; font-src 'self' data:; worker-src 'self' blob:; manifest-src 'self'" always;
add_header Permissions-Policy "camera=(self), microphone=(self), display-capture=(self), geolocation=()" always;
