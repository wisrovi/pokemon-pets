FROM golang:1.22-bookworm

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1-mesa-dev \
    libasound2-dev \
    xorg-dev \
    xvfb \
    xauth \
    && rm -rf /var/lib/apt/lists/*
