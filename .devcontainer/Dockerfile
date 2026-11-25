FROM ghcr.io/astral-sh/uv:0.13.9 AS uv
FROM mcr.microsoft.com/devcontainers/javascript-node:1-24-bookworm
COPY --from=uv /uv /uvx /usr/local/bin/
USER node
RUN uv python install 3.13
