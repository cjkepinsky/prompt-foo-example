FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
COPY . .
RUN npm run build
RUN mkdir -p /app/reports && chown -R node:node /app
USER node
CMD ["npm", "run", "test:smoke"]
