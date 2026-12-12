# Dev image: docker-compose.yml bind-mounts the source and the Vite dev
# server hot-reloads on save. node_modules stays in the image (a named
# volume in compose).
FROM docker.io/library/node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci && sha256sum package-lock.json > node_modules/.lock-sha
EXPOSE 3000
# The node_modules volume outlives image rebuilds: reinstall when the
# bind-mounted lockfile no longer matches the one it was installed from.
CMD ["sh", "-c", "sha256sum -c --status node_modules/.lock-sha 2>/dev/null || { echo 'package-lock.json changed: npm ci'; npm ci && sha256sum package-lock.json > node_modules/.lock-sha; }; exec npx vite"]
