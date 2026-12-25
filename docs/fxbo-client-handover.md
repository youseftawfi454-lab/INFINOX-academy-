# FXBackOffice Integration — Client Handover Checklist

This document lists the **exact credentials, endpoints, and webhook contracts** required from the INFINOX / FXBackOffice team to switch `apps/api` from `sandbox_contract` (**Mock**) to `webhook_and_api` (**Production HTTP**).

> **Zero Guessing Policy**: No undocumented FXBackOffice URLs are hardcoded in the Academy codebase. Every endpoint path is injected securely via environment variables.

---

## 1. Base Connection & Authentication Secrets

Provide the following values via a secure secret manager (never commit to Git or send over plain chat):

| Environment Variable | Required | Description / Example Format |
| --- | --- | --- |
| `FXBO_ADAPTER_MODE` | Yes | Set to `webhook_and_api` in production |
| `FXBO_BASE_URL` | Yes | Base HTTPS origin only, e.g. `https://api.example-fxbo.com` |
| `FXBO_API_KEY` | Yes | Server-to-server scoped API key (read client tier + initiate opening/SSO) |
| `FXBO_WEBHOOK_SECRET` | Yes | High-entropy random secret (≥ 24 chars) used for HMAC-SHA256 webhook signing |
| `FXBO_SSO_REDIRECT_URI` | Yes | Whitelisted callback URL registered in FXBO, e.g. `https://academy.infinox.com/api/fxbo/sso/callback` |
| `FXBO_HTTP_TIMEOUT_MS` | Optional | Default `5000` ms |
| `FXBO_HTTP_MAX_RETRIES` | Optional | Default `2` retries (exponential backoff on 429/5xx only) |
| `FXBO_CB_FAILURE_THRESHOLD` | Optional | Default `5` consecutive failures to open Circuit Breaker |
| `FXBO_CB_COOLDOWN_MS` | Optional | Default `30000` ms before `HALF_OPEN` recovery probe |

Please also confirm the exact **auth header format** (`Authorization: Bearer <FXBO_API_KEY>` vs `X-API-Key: <FXBO_API_KEY>`).

---

## 2. Official API Endpoint Paths

Supply the exact relative paths (starting with `/`) from the client's FXBackOffice API docs:

| Environment Variable | HTTP Method | Expected Purpose |
| --- | --- | --- |
| `FXBO_PATH_ACCOUNT_OPEN` | `POST` | Start Demo/Live account opening and return `{ requestId, redirectUrl, status, expiresAt }` |
| `FXBO_PATH_SSO_AUTHORIZE` | `GET` (Redirect) | SSO authorize URL accepting `state`, `nonce`, `redirect_uri`, `locale` |
| `FXBO_PATH_SSO_TOKEN_EXCHANGE` | `POST` | Exchange `{ code, state, nonce, redirectUri }` for `{ verified, nonce, profile }` |
| `FXBO_PATH_CLIENT_STATUS` | `GET` | Fetch tier/status for `:fxboClientId` (`{ clientId, accountType, accountStatus, updatedAt }`) |
| `FXBO_PATH_CLIENT_SYNC` | `GET` | Fetch non-sensitive profile for `:fxboClientId` (allowlisted fields only) |
| `FXBO_PATH_HEALTH` | `GET` | Lightweight authenticated ping returning `200 OK` |

---

## 3. Strictly Allowed vs Prohibited Fields

### Allowed in Academy DB
- `fxboClientId` (opaque string ID)
- `fullName`
- `email` (and `emailVerified` boolean)
- `countryCode` (ISO-2, e.g. `AE`, `SA`, `GB`)
- `accountType` (`NONE` | `DEMO` | `LIVE` | `VIP`)
- `accountStatus` (`UNLINKED` | `PENDING` | `ACTIVE` | `RESTRICTED` | `SUSPENDED` | `CLOSED`)
- `ibPartnerRef` (optional string)
- `updatedAt` (ISO-8601 timestamp)

### Strictly Prohibited (Stripped Automatically at Adapter & Webhook Boundaries)
- Trading passwords (`MT4`/`MT5`/investor passwords)
- Bank details (`IBAN`, `SWIFT`, account numbers, card numbers, `CVV`)
- KYC documents (`passport`, `nationalId`, proof of address, selfies)
- API keys, webhook secrets, or raw OAuth tokens

---

## 4. Webhook Delivery Contract

Configure FXBackOffice to deliver `POST` requests to:

```text
https://<API_DOMAIN>/api/v1/webhooks/fxbo
```

### Required Security Headers
- `Content-Type: application/json`
- `X-FXBO-Event-Id`: unique immutable UUID/ID per event (enforces idempotency)
- `X-FXBO-Timestamp`: Unix epoch timestamp in seconds (events outside **±5 minutes** are rejected)
- `X-FXBO-Signature`: `sha256=<hex>` where HMAC-SHA256 is computed over `${X-FXBO-Timestamp}.${RAW_REQUEST_BODY}` using `FXBO_WEBHOOK_SECRET`

### Expected Event Types
1. `client.registered`
2. `client.verified`
3. `account.demo_opened`
4. `account.live_activated`
5. `account.vip_upgraded`
6. `account.status_changed`
7. `client.profile_updated`

---

## 5. Production Cutover Checklist
1. Store secrets in vault / deployment env and confirm `NODE_ENV=production` rejects `sandbox_contract`.
2. Whitelist Academy egress IPs (if required by FXBO firewall) and `FXBO_SSO_REDIRECT_URI`.
3. Send one signed test webhook (`client.verified`) and verify `202 Accepted` + `PROCESSED` inside `GET /api/v1/admin/fxbo/webhooks`.
4. Confirm `GET /api/v1/admin/fxbo/status` reports `"adapterMode": "HTTP"`, `"healthy": true`, and `"state": "CLOSED"`.
5. Confirm Academy courses remain accessible if FXBO is unreachable (Circuit Breaker graceful degradation).
