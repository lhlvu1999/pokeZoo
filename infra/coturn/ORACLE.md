# Deployment, validation, and recovery on Oracle Cloud

This document goes with the [README](README.md), which contains the configuration
commands, ports, and limits. The server is not integrated into the game:
deploying this folder does not change players' connections.

## 1. Machine and network

Initial lab profile: Ubuntu ARM64 on Ampere A1 Flex, 2 OCPU, 6 GB of
RAM, and a 50 GB boot disk. Check Always Free eligibility and the
account's remaining quotas before creating resources. Do not confuse temporary
trial credits with permanent free resources. Do not use images with
extra licenses. This profile is not a capacity test.

Use the account's home region. No region guarantees that a free instance
will stay available: Oracle can reclaim idle instances and
there may be no capacity to start them again or create them. See the
[current terms](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm).

- Create a VCN with a public subnet and a `0.0.0.0/0` route to an Internet Gateway.
- Attach a public IPv4, preferably reserved so it can be reassigned within
  the same region. This design needs neither a load balancer nor a NAT Gateway.
- Apply the README's ports both in OCI Security Lists/NSGs and in the
  Ubuntu firewall. Keep the rules needed for administration and return traffic.
- `publicIp` is the OCI public IP; `localIp` is the VNIC's private IPv4 as
  shown by `ip -4 address`. Do not try to bind coturn to the public NAT IP.
- Create the two DNS A records and check them before starting Caddy.
- Install Python 3, Git, and [Docker Engine with Compose v2](https://docs.docker.com/engine/install/ubuntu/).
  Check `docker version` and `docker compose version` as the deploy user.

The coturn, Node, and Caddy images must be downloadable for the chosen architecture.
Real validation of the ARM64 images waits on the OCI deployment.
If a download fails, stop the deployment and review the version; do not replace it
automatically with `latest` or force x86 emulation.

## 2. Deploy a specific revision

Get the official repository and record the SHA that will be tested:

```sh
git clone --depth 1 https://github.com/JPTER78/pokesurvivor.git
cd pokesurvivor
git rev-parse HEAD
cd infra/coturn
```

Do not automatically update
a production branch. Follow "Prepare the files on Linux"
and "Starting the pilot" in the README. Keep `allowAllAuthenticated: false`, add
pilot-account UIDs, and the exact HTTPS origin of the test environment.

The public game does not request these credentials yet. For the WebRTC test,
the trial client must obtain an ID token from the existing project, call
`POST /v1/ice`, and use the returned `iceServers` when creating both peers. Do not put
the HMAC secret in the client or copy tokens into public tools.

## 3. Acceptance log before production

Fill in this table in the deployment review. Publish only summarized
results; keep tokens, player IPs, and detailed logs private.

| Check                                                                                           | Result / date / revision |
| ----------------------------------------------------------------------------------------------- | ------------------------ |
| SHA, architecture, Docker/Compose versions, and image digests recorded                          | Pending                  |
| `docker compose config --quiet`, download, build, and startup succeeded                         | Pending                  |
| API healthy, valid HTTPS, and 8088 reachable only from loopback                                 | Pending                  |
| A real pilot Firebase token accepted; invalid, anonymous, and excluded UID rejected             | Pending                  |
| Two different networks, including mobile: selected candidate is relay and data is bidirectional | Pending                  |
| TURN UDP and TURN TCP tested separately; TLS if enabled                                         | Pending                  |
| A long match outlasts the initial TTL with renewal/reconnection checked                         | Pending                  |
| Service restart, network loss, quotas, and an unreachable API tested                            | Pending                  |
| Traffic, latency, CPU, and memory measured at the target concurrency                            | Pending                  |
| Transfer and certificate alerts configured; an owner assigned                                   | Pending                  |
| Private copy and recovery on a clean machine rehearsed                                          | Pending                  |
| Game integration reviewed: direct preferred, ICE renewal, and failure behavior                  | Pending                  |

A correct HTTP response or an isolated relay candidate does not validate transport.
If direct access fails, falling back to STUN when the API fails does not guarantee a connection:
the integration must report the failure and allow a retry. Networks that only
allow TLS on 443 need another design; this version uses 443 for the API.

Do not widen the pilot list until the relevant tests are done and the
client integration is approved. Always Free capacity and continuity are not
guaranteed. Budget alerts are not an automatic spending cutoff.

## 4. Copy and recovery

Keep, off the VPS, an encrypted private copy of `settings.json`,
`runtime/auth-secret`, TURN certificates if they are used, and their renewal instructions.
Also keep the SHA, digests, DNS, network rules, and the OCI resource inventory.
To avoid reissuing certificates over and over, securely back up the
`caddy_data` and `caddy_config` volumes with Caddy stopped, and restore them keeping
permissions. They contain private keys. Do not upload any of these copies to the repository.

When it goes down:

1. Tell an API failure from a coturn failure, a network failure, or an instance failure with an
   external HTTPS check and an authenticated TURN test. Do not generate artificial load.
2. If OCI only stopped the machine, try to start it; keep the disk and the configuration.
3. If it has to be replaced, create another compatible machine and repeat steps 1 and 2.
   Do not delete the old disk until the copies are checked. Review quotas because
   retained disks and machines that exist at the same time also consume resources.
4. Reassign the reserved IP if it is still available in that region, following the
   [OCI documentation](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/managingpublicIPs.htm).
   If the IP changes, update both DNS records and `publicIp`. Always update
   `localIp` with the new VNIC. A DNS TTL of 300 s helps, but it does not guarantee that every
   client drops its cache immediately.
5. Restore the configuration and the secret before generating files. Create `runtime/`
   at mode 0700 and `runtime/auth-secret` at 0600, owned by the deploy user.
   Restore certificates if `tls` is on. Run `prepare.py --check`,
   `prepare.py`, validate Compose, and start according to the README. Regenerate `.env` on Linux.
6. Repeat the relay test between two networks and restore pilot/general access
   only when it works. Keep the incident record and the recovery time.

Coturn does not store matches, but its active allocations live in memory: no
copy or IP reassignment recovers the previous connections. The client needs to
reconnect. Keeping the secret lets still-valid credentials be used;
if a leak is suspected, rotate it and obtain new credentials.

This is a reproducible manual procedure, not automatic failover or a
Terraform template. If there is no free capacity, wait or use an alternative VPS
approved by the operator. No recovery time is guaranteed while capacity is
missing; a paid deployment requires an explicit decision by the person responsible.
