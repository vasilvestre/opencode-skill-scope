# One image per fixture: the tools, then the project as a Git repository.
FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends bash ca-certificates curl git gcc golang-go make nodejs npm php-cli python3 && rm -rf /var/lib/apt/lists/*
ARG FIXTURE
COPY fixtures/${FIXTURE}/project/ /app/
WORKDIR /app
RUN git config --global user.name Fixture && git config --global user.email fixture@example.com \
 && git init -q -b main && git add -A && git commit -q -m "chore: start"
