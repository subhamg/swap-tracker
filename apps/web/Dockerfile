FROM node:20-alpine AS builder
WORKDIR /app
# Install deps (no lockfile guaranteed in app folder)
COPY package*.json ./
RUN npm install
# Copy rest and build
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package*.json ./
RUN npm install --omit=dev
EXPOSE 3000
CMD ["npm", "start"]

