# Plusone

![main](https://github.com/mgansler/plusone/actions/workflows/main.yml/badge.svg)

## Apps

### Feeds

A RSS feed reader.

See the [PostgreSQL major-version upgrade runbook](apps/feeds/feeds-app/db-upgrade.md) for the production database upgrade procedure.

### Market News Trader

An independent local-news analysis dashboard with rule-based recommendations and paper-trading simulation. It has no broker connection and does not place real orders.

See [the Market News Trader README](apps/market-news-trader/README.md) for setup, configuration, and usage instructions.

### Stgtrails

Trail condition forecasting app for Mountain Bike trails.

### GitHub Status Pipeline

A simple dashboard to keep multiple repositories in check.

## Nx Plugins

### @mgansler/nx-cypress-ct

Generates the configuration for Cypress component testing. Available
on [npmjs.com](https://www.npmjs.com/package/@mgansler/nx-cypress-ct).

## Packages

### @mgansler/cypress-graphql

A wrapper around `cy.intercept` that makes intercepting GraphQL calls easier. Available
on [npmjs.com](https://www.npmjs.com/package/@mgansler/cypress-graphql).

## Ports

| App                    | Frontend                      | Backend | Other                  |
| ---------------------- | ----------------------------- | ------- | ---------------------- |
| borgo                  | [4100](http://localhost:4100) |         |                        |
| elgato                 | [4101](http://localhost:4101) | 3101    |                        |
| feeds                  | [4102](http://localhost:4102) | 3333    | 3334 (Dumm RSS Server) |
| github-pipeline-status | [4103](http://localhost:4103) |         |                        |
| market-news-trader     | [4210](http://127.0.0.1:4210) | 3105    | SQLite file            |
| stgtrails              | [4104](http://localhost:4104) | 3104    |                        |
