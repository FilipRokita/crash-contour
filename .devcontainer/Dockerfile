FROM ghcr.io/astral-sh/uv:0.13.9 AS uv
FROM node:24-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates git \
    && rm -rf /var/lib/apt/lists/*
COPY --from=uv /uv /uvx /usr/local/bin/

USER node
RUN uv python install 3.13
