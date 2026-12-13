# GADDA — owner-only infrastructure inventory

**Restricted internal material, 13 December 2026.** Keep this separately in a secure private repository or owner vault. Do not publish or send to ordinary employees. No secret values are included. Identifiers are historical configuration references; recheck dashboard/runtime before using them. `GADDA_ARCHITECTURE.md` is the system contract; this annex supplies exact addresses and administrative references. Do not use this annex as permission to connect or mutate infrastructure.

## Private access and servers

| Item | Recorded value |
|---|---|
| Cloudflare Zero Trust team | `purple-dust-1ee6` |
| Team domain | `purple-dust-1ee6.cloudflareaccess.com` |
| Private app | `https://staff.gadda.store/admin` (HTTPS 443) |
| Public app | `https://gadda.store` |
| Tunnel | `gadda-tunnel` (two replicas historically) |
| Zabbas admin SSH | `zabbas@100.106.235.121` |
| Zabbas LAN | `192.168.29.138` |
| Zabbas Spock node | `gadda_b` |
| Zabbas Compose | `/home/zabbas/gadda-ha/compose.yaml` |
| Debian admin SSH | `debian@100.103.134.95` |
| Debian LAN | `192.168.29.192` |
| Debian Spock node | `gadda_a` |
| Debian Compose | `/home/debian/gadda-ha/compose.yaml` |
| Database | `gadda-pg17`, DB `gadda`, schema `gadda`, host port `55432`, container port `5432` |
| Staff local listener | `127.0.0.1:55014` (`gadda-ha-staff`) |
| Store local listener | `127.0.0.1:55015` (`gadda-ha-store`) |
| Docker project | `gadda-live` |
| Mac storefront checkout | `~/eurofoam.in/eurofoam/eurofoamdotin` |
| Mac staff checkout | `~/eurofoam.in/eurofoam/staff-eurofoam` |
| Owner database console | `sudo docker exec -it gadda-pg17 psql -U postgres -d gadda` |

Both machines historically report hostname `debian`; identify by IP and node, not hostname alone. The owner uses Tailscale for SSH. On Mac, owner historically runs `sudo tailscaled` manually; WARP and Tailscale routing may conflict. Confirm connectivity before attempting SSH; do not automatically log out or change routes. Never share owner access with staff.

## Cloudflare resources (recorded identifiers, not secrets)

| Binding / resource | Recorded identifier |
|---|---|
| Account | `da30184003d3524052a9b36365e6cffc` |
| Main storefront Worker preview | `https://gadda-main-storefront.zahr-abas166.workers.dev` |
| QA Worker preview | `https://gadda-cloud-operations-preview.zahr-abas166.workers.dev` |
| Primary Hyperdrive | `ef39ec1b1ddb48ae98d9103506401e91` |
| Backup Hyperdrive | `5172dfd3cf104bfba088acdfdbca2438` |
| Primary VPC | `01a268eb-dbde-7141-9868-966f4050cb8c` |
| Backup VPC | `01a26a38-2910-7db1-bca2-9b6cf55f91aa` |
| Preview D1 | `ba8fc13c-95a7-49fc-95da-5d43aa018fba` |
| Live D1 | `45e44455-2f85-49bb-8cdf-1a4a13956045` |
| Turnstile public site key (conversion Worker, historically observed) | `0x4AAAAAAGtA42xhxNxTZtlh` |
| Resend sender | `admin@eurofoam.in` |

Do not copy identifiers into another account or regenerate bindings. D1 live/preview never interchangeable. Primary Hyperdrive label is not the same as Spock node suffix. Recovery configuration and token remain on Zabbas, root-only. The public Turnstile site key is not the secret; secret original value cannot be recovered from Worker secret listing.

## Supabase Studio / FDW (existing owner-only management)

Historical owner dashboard: `https://db.brixtahomeserver.site`. Foreign schema `gadda_live` is distinct from old `gadda` schema; preserve the latter. Both Supabase instances historically have `gadda_live` FDW. Studio internal `supabase_admin` needs dedicated user mapping; prior remote roles `gadda_studio_reader_b` (Zabbas) and `gadda_studio_reader_a` (Debian). Despite names, write upgrade was requested; confirm actual grants, RLS, mapping and write permissions before relying on them. No extra interactive FDW login; ordinary staff have no Studio access. Do not use Studio as substitute for application authorization or direct owner PostgreSQL console. This handover does not verify current Studio credentials or endpoint status.

## Employee message (share only this block with approved employees)

Welcome to GADDA. Install the latest Cloudflare One Client (WARP). In account settings, enroll in Zero Trust organization `purple-dust-1ee6` using the exact email authorized by the administrator. Enter the OTP sent to that email. Connect WARP, then open https://staff.gadda.store/admin and sign in using your individually assigned GADDA credentials. Keep WARP connected while working. Never share OTPs or credentials. Contact the administrator for enrollment/login problems.

## Source and verification note

Exact private addresses, team, tunnel and Studio mapping from original `GADDA_Staff_Onboarding.txt`; D1/Hyperdrive IDs and public site key from provided installer and deployment logs. No new dashboard or host verification performed during documentation creation. Keep actual API keys, passwords, SSH keys, tunnel credentials, VAPID private key, D1 API token, connection strings and session secrets in a separate encrypted credential vault. Do not add actual secret values to this file.
