# 07 - Frontend deployment

The Angular bundle is plain static files served by nginx. It is deployed independently of the
backend jar. Prerequisites: 02 (bundle), 04 (folders), 08 (nginx configured).

## 1. Upload a new release

1. Create a new release folder named with a timestamp, e.g.
   `/var/www/storebilling/releases/<yyyymmddHHMM>/`.
2. Copy the **contents** of `frontend/dist/frontend/browser/` into that folder (so that
   `index.html` is directly inside it). Use your approved transfer tool over SSH.
3. Verify the transferred checksum (02) and check that `index.html`, one `main-*.js` and a
   `styles-*.css` are present. Files must be readable by the nginx user (world-readable).

## 2. Go live

Switch the symlink `/var/www/storebilling/current` to the new release folder. The switch is
instant and needs **no nginx restart or reload**, because nginx resolves the path on each
request.

## 3. Caching behaviour (configured in 08)

- `index.html` is never cached - it must always be re-fetched, because it names the current
  hashed files.
- `*.js` and `*.css` have content-hashed names, so they are cached for a long time.

## 4. Known trade-off: open browser tabs during a release

Most application pages are lazy-loaded chunks with hashed names. A user who had the app open
**before** the release may request an old chunk name that no longer exists in the new folder and
see a loading error until they refresh the page. This is expected and harmless. If it is not
acceptable for your users, copy the new files **over** the existing release instead of creating
a separate folder, so that old chunk files remain available (and clean up periodically).

## 5. Rollback

Switch the `current` symlink back to the previous release folder. Keep the last 3-5 release
folders and remove older ones manually (a human action).

## 6. What must never be here

- No secrets, no `.env` files, no source maps with private information.
- No `localhost:8080` in any `.js` file (check in 02).

## 7. Test layout (user `ubuntu`, folder `/home/ubuntu/retailpos/StoreBilling/`)

The simpler variant used for the first test server. There are no release folders or symlinks.

1. **Upload** the contents of the package's `frontend/` folder (74 files, including `images/`) with
   FileZilla to `/home/ubuntu/retailpos/StoreBilling/frontend/`, so `index.html` sits directly in it.
2. **Publish** to nginx's folder with `sudo`: create `/var/www/storebilling/`, copy the uploaded
   files into it, and make them world-readable. Do not serve from `/home/ubuntu` - nginx would
   answer 403 because the home folder is not traversable by the nginx user.
3. **nginx**: install `config/nginx-storebilling.conf` (HTTP test) as
   `/etc/nginx/sites-available/storebilling`, link it into `sites-enabled`, remove the `default`
   link, run `sudo nginx -t`, and reload only if it says OK.
4. **Ports**: allow TCP 80 in the OCI security list (for a test, only from your own IP) and in the
   VM firewall.
5. **Test**: open `http://<server-ip>/`; the login page loads, requests go to `/api/v1/...`, login
   works, and refreshing a deep link such as `/pos` still works.
6. **Updating later**: upload the new build to the staging folder, take a dated backup copy of
   `/var/www/storebilling/`, then copy the new files over it. Leave old files in place for a day so
   already-open tabs can still load their lazy chunks, then remove stale ones by hand.
7. **HTTPS**: when you have a domain and certificate, switch to `nginx-storebilling-https.conf` (08).

*Draft prepared with AI assistance; requires human review.*
