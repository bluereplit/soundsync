# Deploying SoundSync to a Linux server

This directory contains scripts to install and run SoundSync on a fresh
Ubuntu 22.04 / 24.04 server.

## Architecture

- **PostgreSQL 16** — sessions, participants, sounds, streaming connectors
- **Node.js 20 (api-server)** — Express + WebSocket on `127.0.0.1:8080`
- **nginx** — serves the soundsync frontend (static) at `/`, reverse-proxies
  `/api` and `/ws` to the api-server
- **systemd** — supervises the api-server (`soundsync-api.service`)

## Quick start

On a fresh Ubuntu server:

```bash
# 1. Clone the repo
git clone <your-repo-url> /opt/soundsync
cd /opt/soundsync

# 2. Install system dependencies (Node.js, pnpm, PostgreSQL, nginx)
sudo bash deploy/install.sh

# 3. Create the database, build the app, write /etc/soundsync.env
sudo bash deploy/setup.sh

# 4. Install and start the systemd service
sudo bash deploy/install-service.sh

# 5. Install the nginx site (optionally pass a domain)
sudo SERVER_NAME=soundsync.example.com bash deploy/install-nginx.sh
```

Browse to `http://<server-ip>/` (or your domain) and you should see SoundSync.

## Configuration

`deploy/setup.sh` writes `/etc/soundsync.env` with the runtime config:

```
DATABASE_URL=postgresql://soundsync:<password>@127.0.0.1:5432/soundsync
SESSION_SECRET=<random hex>
PORT=8080
NODE_ENV=production
```

Override defaults by exporting environment variables before running setup:

```bash
sudo DB_NAME=mydb DB_USER=myuser DB_PASSWORD=secret APP_PORT=8080 \
  bash deploy/setup.sh
```

## Operating

```bash
# Service control
sudo systemctl status  soundsync-api
sudo systemctl restart soundsync-api
sudo systemctl stop    soundsync-api

# Logs
journalctl -u soundsync-api -f
sudo tail -f /var/log/nginx/access.log /var/log/nginx/error.log
```

## Updating

```bash
cd /opt/soundsync
git pull
sudo bash deploy/setup.sh           # rebuilds + re-pushes schema
sudo systemctl restart soundsync-api
sudo systemctl reload  nginx
```

## HTTPS (optional)

Once a domain is pointed at the server:

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d soundsync.example.com
```

## Firewall

The installer doesn't open ports for you. If `ufw` is enabled:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

## Files

| File | Purpose |
| --- | --- |
| `install.sh` | Installs Node.js 20, pnpm, PostgreSQL 16, nginx |
| `setup.sh` | Creates DB + user, builds app, writes `/etc/soundsync.env` |
| `install-service.sh` | Installs and starts `soundsync-api.service` |
| `install-nginx.sh` | Installs the nginx site config |
| `soundsync-api.service` | systemd unit template |
| `nginx/soundsync.conf` | nginx site template |
