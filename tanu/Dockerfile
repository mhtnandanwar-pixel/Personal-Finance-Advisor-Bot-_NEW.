FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev \
    && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /app/core
COPY core/finance_core.c ./core/finance_core.c
RUN gcc -std=c11 -O2 -Wall -Wextra -Werror core/finance_core.c -lm -o core/finance_core

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
RUN mkdir -p /app/core
COPY --from=build /app/core/finance_core ./core/finance_core
COPY server.js package.json ./
COPY public ./public
EXPOSE 3000
CMD ["node", "server.js"]
