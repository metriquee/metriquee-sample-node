# The build context is the MAIN folder (the parent of this repo): the SDK is built from the sibling
# metriquee-node checkout, never installed from npm.
#
#   docker compose up -d --build   (see docker-compose.yml)

FROM node:24-alpine AS build
WORKDIR /src

# 1. Build the SDK
COPY metriquee-node/package.json metriquee-node/package-lock.json metriquee-node/
RUN npm --prefix metriquee-node ci
COPY metriquee-node/ metriquee-node/
RUN npm --prefix metriquee-node run build

# 2. The sample's dependencies, then the SDK as npm would install it (--install-links packs it first)
COPY metriquee-sample-node/package.json metriquee-sample-node/package-lock.json metriquee-sample-node/
RUN cd metriquee-sample-node && npm ci && npm install --no-save --install-links ../metriquee-node
COPY metriquee-sample-node/src/ metriquee-sample-node/src/

FROM node:24-alpine
WORKDIR /app
COPY --from=build /src/metriquee-sample-node .
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
USER node
CMD ["node", "--import", "./src/instrument.js", "src/app.js"]
