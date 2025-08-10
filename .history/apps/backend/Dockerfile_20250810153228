FROM node:20-alpine

WORKDIR /app

COPY . .
COPY package.json package-lock.json ./
RUN npm ci && npm run build && npm ci --omit=dev

ENV PORT=4000
EXPOSE 4000
CMD ["npm", "run", "start:prod"]

