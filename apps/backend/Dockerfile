FROM node:20-alpine

WORKDIR /app

# Install deps first (no lockfile in this app folder in CI/monorepo builds)
COPY package*.json ./
RUN npm install

# Copy source and build
COPY . .
RUN npm run build

# Keep runtime lean
RUN npm prune --omit=dev

ENV PORT=4000
EXPOSE 4000
CMD ["npm", "run", "start:prod"]

