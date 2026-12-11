# 08 - nginx and TLS

nginx terminates HTTPS, serves the Angular files, and proxies only `/api/` (plus the public
health endpoint) to the backend. Because only `/api/` is proxied, Swagger (`/swagger-ui.html`,
`/v3/api-docs`) and the rest of the actuator are **not reachable from outside** - a second layer on
top of disabling Swagger in 06.

## 1. Obtain the TLS certificate (Let's Encrypt)

Prerequisites: the DNS `A` record from 03 points at the VM, and ports 80 and 443 are open in
both the OCI rules and the VM firewall (04).

1. Install `certbot` (follow the current Let's Encrypt/Certbot instructions for Ubuntu).
2. Request a certificate for `<your.domain>` using the nginx plugin or the webroot method
   (`/var/www/letsencrypt`) while only the port-80 block below is active.
3. Confirm that automatic renewal is scheduled and test it with a dry run
   (`certbot renew --dry-run`).

If you use an OCI Load Balancer instead, terminate TLS there and skip this section.

## 2. Site configuration (for review)

File `/etc/nginx/sites-available/storebilling`, linked into `sites-enabled`. Replace
`<your.domain>`.

```
server {
    listen 80;
    listen [::]:80;
    server_name <your.domain>;

    location /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
    location / { return 301 https://$host$request_uri; }
}

server {
    # "http2" on the listen line works on every nginx version; newer releases (1.25.1+) also
    # accept a separate "http2 on;" directive and warn that this form is deprecated.
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name <your.domain>;

    ssl_certificate     /etc/letsencrypt/live/<your.domain>/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/<your.domain>/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    root /var/www/storebilling/current;
    index index.html;
    client_max_body_size 10m;

    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options DENY always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    # Enable HSTS only after HTTPS has been verified end to end:
    # add_header Strict-Transport-Security "max-age=31536000" always;

    # API -> Spring Boot (bound to localhost)
    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    # Public health endpoint (status only; details require authentication in the app)
    location = /actuator/health { proxy_pass http://127.0.0.1:8080; }

    # Hashed assets: cache for a long time; a missing file is a 404, never index.html
    location ~* \.(js|css)$ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        add_header X-Content-Type-Options nosniff always;
        try_files $uri =404;
    }

    location = /index.html {
        add_header Cache-Control "no-cache";
        add_header X-Content-Type-Options nosniff always;
    }

    # Angular path routing: unknown routes fall back to index.html (fixes 404 on refresh)
    location / { try_files $uri $uri/ /index.html; }
}
```

nginx gotcha: an `add_header` inside a `location` **replaces** the headers inherited from the
`server` block, which is why the security header is repeated in the two locations above. Repeat
any other header you add at server level in those locations too.

## 3. Enable

1. Remove the default site from `sites-enabled`, link the StoreBilling site.
2. Test the configuration with `nginx -t`; only if it reports OK, reload nginx.
3. Check the certificate chain and TLS versions from outside (for example with an online TLS
   test or `openssl s_client`).

## 4. Hardening options

- Rate-limit `/api/v1/auth/` with `limit_req` to slow brute-force login attempts.
- Restrict `/actuator/health` to monitoring addresses with `allow`/`deny` if you do not need it
  public.
- Add a Content-Security-Policy after testing it against the application.

*Draft prepared with AI assistance; requires human review.*
