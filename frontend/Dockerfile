# Release image: `vite build` in a build stage, then only the static dist/
# served by `serve` on :3000 as the unprivileged `node` user.
FROM docker.io/library/node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Public browser values (see README); empty builds the app without Google Drive.
ARG VITE_GOOGLE_CLIENT_ID="" VITE_GOOGLE_API_KEY="" VITE_GOOGLE_APP_ID=""
# The release image serves the app at the root, not under the Pages path.
ENV VITE_BASE=/
RUN npm run build

FROM docker.io/library/node:24-slim
WORKDIR /app
RUN npm install -g serve@14.2.6 \
 && npm cache clean --force
# NO_UPDATE_CHECK: serve would otherwise phone npm and write a cache file.
ENV NODE_ENV=production \
    NO_UPDATE_CHECK=1
COPY --from=build /app/dist ./dist
# the image's unprivileged `node` user, by uid so the host can resolve it
USER 1000:1000
EXPOSE 3000
CMD ["serve", "-s", "dist", "-l", "3000", "--no-clipboard"]
