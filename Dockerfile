FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html ./
COPY src ./src
RUN npm run build
FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY src/inventory.json src/language.mjs ./src/
COPY server ./server
USER node
CMD ["node", "server/index.mjs"]
