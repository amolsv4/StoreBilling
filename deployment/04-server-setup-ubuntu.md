# 04 - Server setup (Ubuntu VM)

Performed by the operator over SSH as the image's default `ubuntu` user, using the key whose
public half was registered in 03. Perform each step once per new server.

## 1. Connect and update

1. Connect with SSH on port 22 using your private key. Never copy the private key to the server
   or share it.
2. Refresh the package index and install all pending updates (`apt update`, `apt upgrade`).
   Reboot if a new kernel was installed.
3. Enable automatic security updates (the `unattended-upgrades` package).
4. Leave the server timezone at UTC - the application stores and serialises times in UTC.

## 2. Firewall on the VM (second firewall)

Access is controlled in **two** places: the OCI security rules (03) **and** the firewall inside
the VM. Oracle's Ubuntu images commonly ship with restrictive `iptables` rules that allow only
SSH, so ports 80 and 443 stay blocked even when OCI allows them. This is the most common cause
of "works on the VM, not from outside".

1. Check which firewall is active on your image (inspect the current `iptables` rules; confirm
   whether `ufw` is enabled). **Do not assume** - follow Oracle's guidance for your image version.
2. Allow inbound TCP 80 and 443 **before** any final reject rule, keep SSH (22) allowed, and make
   the change persistent across reboots (for iptables-based images, the
   `netfilter-persistent` package).
3. Do not add rules for 8080 or 3306.

## 3. SSH hardening

- Key-based login only (disable password authentication).
- Disable direct root login.
- Keep SSH restricted to `<admin-ip-cidr>` in the OCI rules as well.
- Optional: install `fail2ban`.

## 4. Service user

Create a dedicated **system** user, `storebilling`, with no login shell and no password. The
application runs as this user - never as `ubuntu` or root.

## 5. Install Java 25 (Amazon Corretto)

1. Follow the official instructions in the
   [Corretto 25 user guide](https://docs.aws.amazon.com/corretto/latest/corretto-25-ug/generic-linux-install.html):
   import Amazon's public signing key, add Amazon's apt repository, update the package index.
2. Install the package `java-25-amazon-corretto-jdk` (the package name given in the Corretto 25
   guide; confirm it before installing). The package may pull in GUI-related libraries; they are
   not needed on a server.
3. Verify that `java -version` reports version 25 and note the real path of the `java`
   executable (used in the service unit in 06).

## 6. Install nginx

Install nginx from Ubuntu's repositories (package `nginx`) and make sure it starts at boot. Remove
the default sample site when you enable the StoreBilling site in 08.

## 7. Folders and permissions

| Path | Owner / mode | Purpose |
|---|---|---|
| `/opt/storebilling/releases/<version>/` | root, readable by `storebilling` | Backend jars per release |
| `/opt/storebilling/current` | symlink to a release folder | The jar systemd runs |
| `/etc/storebilling/storebilling.env` | root, mode `600` | Environment file with secrets (06) |
| `/var/log/storebilling/` | `storebilling` | Application log file |
| `/var/www/storebilling/releases/<timestamp>/` | root, world-readable | Frontend files per release |
| `/var/www/storebilling/current` | symlink to a release folder | What nginx serves |
| `/var/www/letsencrypt/` | root | Optional webroot for certificate validation |

The `storebilling` user must **not** be able to write to the jar or the UI folders.

## 8. Verification before moving on

- SSH key login works; password login is refused.
- `java -version` shows 25.
- nginx is running and the default page is reachable on port 80 from outside (proves the OCI
  rules and the VM firewall both allow it).
- Ports 8080 and 3306 are **not** reachable from outside.

*Draft prepared with AI assistance; requires human review.*
