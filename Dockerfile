FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
RUN mkdir -p /app/reports && chown -R node:node /app
USER node
CMD ["npm", "run", "test:smoke"]
