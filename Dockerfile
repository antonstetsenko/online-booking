FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY drizzle ./drizzle
COPY src/shared ./src/shared
COPY src/server ./src/server
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
# Node 26 сам убирает типы из .ts, поэтому серверу не нужна отдельная сборка.
CMD ["node", "src/server/main.ts"]
