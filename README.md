# Midway: Debugging Proxy & E2E Mocking Platform

Midway is a powerful debugging proxy, end-to-end (E2E) testing, and data mocking platform built on top of **Whistle**, **Playwright**, and **Express.js**.

It provides developers and QA engineers with a seamless way to intercept, modify, inspect, and mock HTTP/HTTPS/WebSocket traffic during development and automated testing.

## Tech Stack

- **Proxy Engine**: [Whistle](https://github.com/avwo/whistle) - A Node-based multi-platform web debugging tool.
- **Control & Mock Server**: [Express.js](https://expressjs.com/) - Provides dynamic mock management, REST APIs, and a dashboard control plane.
- **E2E Automation**: [Playwright](https://playwright.dev/) - Modern end-to-end testing framework configured to route all traffic through the Whistle proxy with automated mock states.

## Key Features

1. **E2E Testing with Proxy Routing**: Easily route Playwright browser instances through Whistle to inspect headers, simulate network latencies, or inject custom failure codes.
2. **Dynamic Mocking & Data Overrides**: Programmatically swap out API responses on-the-fly via an Express control server that manages Whistle's ruleset dynamically.
3. **HTTPS Interception & Decryption**: Complete SSL decryption capabilities for deep packet inspection.
4. **WebSocket Interception**: Inspect and modify real-time WebSocket frames.
5. **Zero-Config Environments**: Easily spawn temporary, isolated proxy/mock instances for CI/CD pipelines.

## Project Structure

```text
midway/
├── README.md           # Project overview and documentation
├── package.json        # Project dependencies and scripts
├── src/
│   ├── proxy.js        # Whistle proxy programmatical runner/manager
│   ├── server.js       # Express control plane & Mock API server
│   └── rules/          # Predefined Whistle proxy rules
├── tests/
│   ├── e2e/            # Playwright end-to-end tests
│   └── play-mock.spec.js # Example spec demonstrating mocked proxy testing
└── config/
    └── certs/          # Root CA certificates for Whistle SSL decryption
```

## Getting Started

*(Detailed installation and usage instructions will be added as the implementation progresses.)*
