# Coturn prepared for a VPS

**Status: package prepared; not deployed and not connected to the game** (PR #227 by
aaronariasperez, integrated into `main`). It does not hire resources, does not touch DNS, and does not modify Firebase.
The operator can deploy and validate it by following the [Oracle guide](ORACLE.md).
Turning it on in the game requires the integration and validation described below.

## What it includes

- Coturn `4.18.0-r0`, with UDP/TCP 3478 and UDP relay 49160–49559. Host network on Linux.
- A credentials API on Node 24 and Firebase Admin `14.5.0`, with a lockfile.
- Caddy `2.11.7` for the API's HTTPS; certificates renewed automatically.
- A config and 256-bit secret generator; private files are
  ignored by Git. No production secret is generated or published now.
- Temporary HMAC credentials; ID-token verification for the existing project
  `pokesurvivor-free`; a closed pilot through a list of authorized UIDs.
- Quotas for allocations, bandwidth, memory, and log rotation. Private destinations,
  loopback, provider metadata, and IPv6 destinations are blocked. First version is IPv4.

Coturn carries data between browsers when they cannot connect directly.
The API only hands out credentials; it does not receive game state. Firebase still
handles signaling as before. There is no need to enable Identity Platform,
create Cloud Functions, turn on extra Firestore, or use a service-account key.

## Before deployment

Agree with the author on a dedicated Linux VPS, or one with no services occupying 80, 443, 3478,
5349, and 8088, with a stable public IPv4. Install Docker Engine and Compose v2 using
the provider's / Docker's official instructions, and keep the clock synchronized.
Access to the Docker group is equivalent to administrative privileges on the host.

Create two A records: `turn.<domain>` and `ice.<domain>` pointing at the public IPv4.
Use direct DNS, **with no Cloudflare HTTP proxy**, for both in this setup.
Do not publish AAAA records yet. Review CAA restrictions if any exist.

No size or provider has been chosen: estimates of concurrency,
the percentage of matches that will use TURN, and included transfer are needed. The quotas below
are values for a pilot, not a capacity promise or a monthly spending limit.

### Firewall ports on the provider and on the VPS itself

| Inbound                   | Source                             | Use                                        |
| ------------------------- | ---------------------------------- | ------------------------------------------ |
| SSH configured on the VPS | Admin IP/network only              | Administration                             |
| TCP 80 and 443            | Internet                           | API HTTPS and ACME issuance/renewal        |
| UDP and TCP 3478          | Internet                           | Client → coturn                            |
| UDP 49160–49559           | Internet                           | Relay ports; honor any change to the range |
| TCP 5349                  | Internet, only when enabling `tls` | Optional TURN over TLS                     |
| TCP 8088                  | **Never open**                     | Internal API bound to 127.0.0.1            |

Outbound must allow DNS, HTTPS to Google/ACME, and UDP to the other players'
public ports, not only to the local range 49160–49559. Keep established return
traffic. Do not apply a firewall policy that cuts off the current SSH.
No destructive or provider-specific firewall commands are provided.

## Prepare the files on Linux

Copy this folder to the VPS. Run as the deploy user, not as root:

```sh
cd infra/coturn
cp settings.example.json settings.json
# Edit settings.json with an editor before continuing.
python3 prepare.py --check
python3 prepare.py
docker compose config --quiet
docker compose pull
docker compose build credentials
```

Fields that must be changed:

- `turnHost`, `apiHost`, `acmeEmail`: real names and the operator's email.
- `publicIp`: stable public IPv4.
- `localIp`: the interface address, checked with `ip -4 address`.
  On a VPS with a direct public IP it matches `publicIp`. On Oracle/GCP with NAT it is usually
  private: `external-ip=PUBLIC/PRIVATE` is generated. NAT must preserve the ports.
- `allowedUids`: UIDs of the Firebase accounts chosen for the pilot. With the list
  empty, nobody gets credentials, even with a valid session.
- `origins`: exact authorized HTTPS origins, with no trailing slash and no wildcards.
- `allowAllAuthenticated`: leave `false` for the pilot. `true` allows every
  non-anonymous account in the project, which increases exposure to abuse.

The generator rejects example placeholders, insecure configurations, and inconsistent
ranges. The secret is kept when it is run again. The coturn and API
containers use the operator's UID/GID; secret files are mode 0600.
Do not copy a Windows `.env`: regenerate it on Linux. Do not share `runtime/`, `certs/`,
or `settings.json` in a PR. Back them up only in private storage.

## Starting the pilot

```sh
docker compose up -d
docker compose ps
docker compose logs --tail=80 coturn credentials https
curl --fail http://127.0.0.1:8088/healthz
```

Caddy's startup requests a real public certificate for `apiHost`.
The health check only verifies that the API responds; **it does not test the relay**.
Check that coturn does not log unknown options, permission errors, or
nonexistent listen addresses. `ss -lntup` must confirm that 8088 listens only
on loopback and that no admin interfaces are exposed.

The API accepts `POST https://ice.<domain>/v1/ice`, with no body, with:

```text
Origin: https://pokesurvivor.com
Authorization: Bearer <Firebase ID token of a pilot account>
```

It returns `expiresAt` and an `iceServers` array compatible with WebRTC. It never returns
the shared secret. Do not paste tokens or credentials into public tickets, commands
with history, or third-party sites. Origin/CORS does not replace authentication:
external clients can spoof Origin, but they still need a valid token.

The SDK verifies signature, issuer, audience, and expiry. It does not check revocation/blocking
on every request: an ID token already issued can keep being accepted until it expires.
Removing a UID from the pilot and restarting the API cuts off new credentials for that account;
ones already issued are not revoked by that. The Authorization header is not logged.
Coturn logs can contain IP addresses/users: treat them as private operational data.

### Real relay check, still pending

Before turning it on for everyone, test with two browsers/machines on different networks,
including a mobile connection, using pilot credentials and temporarily
`iceTransportPolicy: 'relay'` in a test environment. The DataChannel must open
and carry messages both ways. Inspect the selected ICE pair:
it must have a `relay` candidate; gathering a single candidate does not prove connectivity.

Test UDP and TCP separately, TLS if it is enabled, reconnection, two players both
behind restrictive NAT, expiry/renewal, the quota limit, and invalid credentials.
Then restore `iceTransportPolicy: 'all'`: the direct connection stays preferred.
Record the results with the acceptance list in the Oracle guide.

## TLS for TURN, optional

Caddy's HTTPS protects the API; **it does not turn UDP/TCP TURN into TURN TLS**.
The WebRTC DataChannel still uses its end-to-end DTLS encryption, but for
networks that require TURN over TLS these steps have to be completed:

1. Obtain a certificate for **`turnHost`** with an ACME client, preferably
   with automated DNS validation. Do not use a self-signed certificate in production.
2. Install the real files `certs/fullchain.pem` and `certs/privkey.pem`, readable
   by the deploy user; key at 0600. Do not mount symlinks that
   point outside the mounted folder.
3. Set `tls: true`, regenerate, and recreate coturn and the API. Open TCP 5349.
4. Automate ACME renewal with a hook that copies both PEMs and restarts coturn
   in an agreed window. Caddy does NOT renew these two external files.

The package does not offer TURN/TLS on 443: that port belongs to the API's HTTPS.
If the target networks also block 5349, another IP will be needed, or the
TLS termination redesigned, before claiming coverage for those networks.

## Later integration in the game (not enabled here)

Request credentials with `G.DB.fb.auth.currentUser.getIdToken()` and the approved
endpoint before creating each RTCPeerConnection (offer and answer). Add their
`iceServers` to the current STUN servers. Cache per user until a few minutes before
`expiresAt`, clear on sign-out, and if the API fails keep going with direct STUN.
The HMAC secret never goes in public JavaScript, the client Firebase SDK, or build variables.

Credentials last between 55 and 60 minutes by default (they are grouped into
five-minute intervals). A connection can outlive the broker token, but
do not assume TURN renewals will work indefinitely: test long
matches and prepare renewal with `setConfiguration` and a coordinated ICE restart before
expiry. If the game needs more margin, raise `credentialTtl` up to 7200
seconds, understanding the longer useful life of stolen credentials.

The game's current timeouts are short for some networks: check them in the
pilot. Do not enable the Realtime Database relay or force relay in production.
This integration needs a separate review and the author's approval.

## Operation, limits, and shutdown

Initial values: 200 global allocations, 12 per TURN user, 1 MiB/s per
allocation, and 3 MiB/s of configured global capacity (3 MiB/s × 31 days ≈ 8.4 TB:
that stays under Oracle Always Free's 10 TB/month of free egress). Coturn treats inbound and outbound
separately. An allocation is not necessarily one player; there can be
several per connection. Temporary usernames change per interval:
do not read their quota as a permanent limit per Firebase account.

The API limits to 6 requests/UID/minute, 30/IP/minute, 300 global/minute, and
32 concurrent verifications; local counters reset when the process restarts.
It is a pilot instance, not a distributed anti-abuse mechanism. Very low limits
can affect shared networks or retries: adjust with real data.

Watch cumulative and daily egress transfer with the provider's metrics,
quota errors, CPU, memory, logs, and certificate expiry. Bandwidth
quotas do not stop you from using many TB/month. Define alerts and a shutdown
procedure with the author before a general deployment.

```sh
# Stops new credentials; existing ones stay valid for a while.
docker compose stop credentials
# Full stop: cuts off matches that use this relay.
docker compose stop
```

Changes to `settings.json`: run `python3 prepare.py` and
`docker compose up -d --force-recreate` in an agreed window; restarting coturn
interrupts allocations. Changes to the API code also require
`docker compose build credentials`. Secret rotation must be coordinated between
coturn and the API: make a private copy, replace `runtime/auth-secret` with 32
random bytes in hexadecimal, regenerate, and recreate both services; previous
credentials stop working. Do not change the secret automatically on every start.

To update versions, review the security notes, pin the new image, and
test the pilot. The Node image uses the maintained `24-alpine` line; when deploying,
record the real digests of every image so you can reproduce or roll back.
A rollback must never restore a version with a known vulnerability.

## Validation done on this machine

```sh
node --test infra/coturn/tests/broker.test.mjs
python -m unittest discover -s infra/coturn/tests -p 'test_*.py'
```

8 service tests and 5 generator tests pass. They cover HMAC, expiry, CORS,
simulated authentication, the pilot list, rate limits, NAT mapping, config rejection,
blocking of private destinations, and keeping the secret. The official SDK was loaded and
rejection of an invalid token was checked with no service account. Lockfile installed;
`npm audit` reported zero vulnerabilities during preparation.

**No Docker installed here:** `docker compose config`, images,
a real coturn, ACME, verification of a real ID token, and WebRTC/NAT tests were not run. The
desktop was not controlled. The earlier operational review is mandatory before
considering it validated for production. It changes no game file, so
there is no reason to regenerate the bundle or add player news.

## Official references consulted

- [Coturn: official image and host network](https://github.com/coturn/coturn/blob/master/docker/coturn/README.md)
- [Docker release 4.18.0-r0](https://github.com/coturn/coturn/releases/tag/docker/4.18.0-r0)
- [Options of the pinned configuration](https://github.com/coturn/coturn/blob/docker/4.18.0-r0/docker/coturn/turnserver.conf)
- [Firebase: verify ID tokens](https://firebase.google.com/docs/auth/admin/verify-id-tokens)
- [Caddy: automatic HTTPS](https://caddyserver.com/docs/automatic-https)
- [Docker: host network](https://docs.docker.com/engine/network/drivers/host/)
