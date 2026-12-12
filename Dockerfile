FROM node:20-slim

# Install C, C++, Java, and Python compilers/runtimes
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    g++ \
    libc6-dev \
    default-jdk-headless \
    python3 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json server.js ./
COPY public ./public

ENV PORT=3456
EXPOSE 3456

CMD ["node", "server.js"]
