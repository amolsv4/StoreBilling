# 03 - Oracle Cloud infrastructure

Performed by the operator in the OCI Console (or the organization's approved IaC process).
Record every resource name and OCID in your own inventory - not in this repository.

## 1. Compartment and tags

1. Create (or choose) a compartment for StoreBilling, e.g. `storebilling-prod`.
2. Apply consistent tags (environment, owner, cost centre) and set a budget alert.

## 2. Network (VCN)

1. Create a VCN with a CIDR you control, e.g. `<vcn-cidr>`.
2. Create two subnets:
   - **Public subnet** - holds the application VM (internet gateway + route to it).
   - **Private subnet** - holds the MySQL HeatWave DB system (no route from the internet).
3. Create an Internet Gateway and add its route to the public subnet's route table only.

## 3. Security rules (security lists or network security groups)

Prefer network security groups (NSGs) so rules follow the resource.

| Resource | Direction | Protocol/port | Source / destination | Why |
|---|---|---|---|---|
| App VM | Ingress | TCP 443 | `0.0.0.0/0` (or your allowed ranges) | HTTPS for users |
| App VM | Ingress | TCP 80 | `0.0.0.0/0` | Redirect to HTTPS and certificate validation |
| App VM | Ingress | TCP 22 | `<admin-ip-cidr>` **only** | SSH for the operator |
| App VM | Egress | all | `0.0.0.0/0` | OS updates, certificate renewal |
| DB system | Ingress | TCP 3306 | App VM NSG / public subnet CIDR **only** | Application database access |
| DB system | Ingress | everything else | none | MySQL X protocol (33060) is not needed |

Never open 8080 (the application binds to localhost behind nginx) or 3306 to the internet.

## 4. MySQL HeatWave DB system

1. Create a MySQL HeatWave DB system in the **private subnet**.
2. **Version:** MySQL 8.4 LTS (the project is built and tested against 8.4). HeatWave supports
   8.4.x and new systems default to the newest 8.4 patch - confirm the version offered in the
   console when you create it. Existing systems are not upgraded automatically.
   See the [HeatWave release notes](https://docs.oracle.com/iaas/releasenotes/mysql-database/heatwave-940-846-8043.htm).
3. Choose shape, storage and single-instance vs HA per the sizing decision in 01.
4. Set the **administrator** username/password. Generate a strong password, store it in the
   password manager/Vault, and use it only for DBA tasks - **never as the application's login**.
5. Enable **automated backups** with the agreed retention, and set a maintenance window.
6. Note the DB system's private IP/hostname for the connection URL in 06.

## 5. Compute VM

1. Image: a current Ubuntu LTS image (confirm the release offered in the console).
2. Shape: per the sizing decision. The jar is platform independent; check Corretto 25 availability
   for the CPU architecture you choose.
3. Boot volume: at least 50 GB (jar releases, UI releases, logs).
4. Place it in the **public subnet** and attach the VM NSG from section 3.
5. Add the operator's **public** SSH key only.
6. Allocate a **reserved public IP** and attach it so the address survives stops/restarts.

## 6. DNS

1. Create an `A` record `<your.domain>` pointing to the reserved public IP.
2. Wait for propagation before requesting the TLS certificate (08).

## 7. Optional components

- **OCI Vault** for storing secrets instead of only a password manager.
- **OCI Load Balancer** with the TLS certificate instead of terminating TLS on the VM. If used,
  its health check path is `/actuator/health` and the backend set points to the VM. This adds
  cost and one more thing to maintain; start without it unless you need a second VM.
- **OCI Monitoring alarms** on VM CPU, memory and disk, and on DB storage (see 10).

## 8. Output of this step (hand over to 04-06)

`<server-ip>`, `<your.domain>`, `<db-private-ip-or-hostname>`, DB admin credentials location,
VM SSH access confirmed from `<admin-ip-cidr>`.

*Draft prepared with AI assistance; requires human review.*
