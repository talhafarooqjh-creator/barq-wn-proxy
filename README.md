# VMS Panel — Setup Guide

## Project Structure
```
vms/
├── server.js          # Node.js backend (Express + API)
├── package.json       # Dependencies
├── public/
│   └── index.html     # Frontend SPA (all roles)
├── data/
│   └── db.json        # Auto-created JSON database
└── uploads/
    └── tmp/           # Temp upload folder
```

---

## Installation (Hetzner CX53)

### 1. Install Node.js
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### 2. Upload project files to server
```bash
# On your local machine:
scp -r vms/ root@YOUR_SERVER_IP:/root/vms
```

### 3. Install dependencies
```bash
cd /root/vms
npm install
```

### 4. Create data directory
```bash
mkdir -p data uploads/tmp
```

### 5. Start server
```bash
# Development
npm run dev

# Production (with PM2)
npm install -g pm2
pm2 start server.js --name vms-panel
pm2 startup
pm2 save
```

---

## First Run

On first start, admin account is auto-created:
- **Username:** admin
- **Password:** admin123

⚠️ Change password immediately after login!

---

## Access

- **Panel URL:** `http://YOUR_SERVER_IP:4000`
- **API URL:** `http://YOUR_SERVER_IP:4000/api`

---

## Nginx (Optional — for domain)

```nginx
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass http://localhost:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
sudo apt install nginx
sudo nano /etc/nginx/sites-available/vms
# Paste above config
sudo ln -s /etc/nginx/sites-available/vms /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

---

## WhatsApp Setup (Per Manager)

1. Manager logs in → Goes to **WhatsApp** section
2. Clicks **Generate QR Code**
3. Opens WhatsApp on phone → Linked Devices → Link a Device
4. Scans QR code
5. WhatsApp is now linked for payment notifications

---

## CSV Number Format

Upload numbers in this format (no header row needed):
```
8801629656852,Robi_com,BD,ClientName,31.03
8801625131415,Robi_com,BD,,31.03
```

Columns: `NUMBER, OPERATOR, COUNTRY, CLIENT_NAME, DATE_RECEIVED`

- Country is **auto-detected** from phone number prefix — file field is ignored
- Client name must match exactly as in the system
- Empty client = unassigned (goes to pool)

---

## SMS Stats Excel Format

Expected sheets:
- `By Service` — Operator, Service/Phone, date columns, Total
- `By Phone` — Same structure
- `SMS Details DD-MM-YYYY` — Phone, Service, Text, Time

---

## Data Retention

- SMS Reports: **Last 3 months only** (auto-deleted daily at 2 AM)
- Numbers: **Permanent**
- Payments: **Permanent**
- Upload History: **Permanent**

---

## Key Rules

| Rule | Details |
|------|---------|
| Blacklist | User returns/removes number → blacklisted permanently for that user |
| Remove file | Numbers instantly deleted from everywhere — no recovery |
| No prices | No rates or amounts shown to anyone in the panel |
| WA required | Client profile must have WhatsApp number |
| Username | Cannot be changed once set |
| 3-month data | SMS reports older than 3 months auto-purged |

---

## Environment Variables (Optional)

```bash
export PORT=4000
export JWT_SECRET=your_super_secret_key_here
```

Or create `.env` file:
```
PORT=4000
JWT_SECRET=your_super_secret_key_here
```
