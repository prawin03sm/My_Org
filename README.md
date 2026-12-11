# Maison Mira boutique portfolio

A three-tier boutique portfolio and inquiry application.

## Technology

- **Frontend:** React + Vite (JavaScript)
- **Backend:** Node.js + Express REST API (JavaScript)
- **Database:** MySQL 8

The frontend displays the studio portfolio and sends customer inquiries. The owner signs in to upload or remove portfolio images and review or update inquiry status. Inquiry records are saved in MySQL, and optional SMTP settings send the owner an email when a customer submits the form.

## Prerequisites

- Node.js 18 or newer and npm
- MySQL 8 (local or hosted)

## Setup

1. Create the database tables by running `database/schema.sql`:

   ```sh
   mysql -u root -p < database/schema.sql
   ```

2. Create backend configuration from the example:

   ```sh
   # macOS / Linux
   cp backend/.env.example backend/.env

   # PowerShell
   Copy-Item backend/.env.example backend/.env
   ```

   Edit `backend/.env`. Set the MySQL credentials, a private `OWNER_PASSWORD`, and a long random `JWT_SECRET`. Never commit this file.

3. Install dependencies in each package:

   ```sh
   npm install
   npm install --prefix backend
   npm install --prefix client
   ```

4. Start the frontend and API:

   ```sh
   npm run dev
   ```

   Open <http://localhost:5173>. The API runs at <http://localhost:4000> and the Vite development server proxies API and image requests to it.

## Owner email notifications

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, and `OWNER_EMAIL` in `backend/.env`. If SMTP is not configured, inquiries are still saved and shown in the owner dashboard.

## Production notes

Run `npm run build --prefix client` to create the frontend bundle in `client/dist`. Serve that bundle from a static host or web server and run the Express API separately. Set `CLIENT_URL` to the deployed frontend origin, use HTTPS, and keep `backend/.env` private. The uploaded image files live in `backend/uploads`; use persistent storage or object storage for deployment. The owner password can also be stored as a bcrypt hash in `OWNER_PASSWORD` (hashes beginning with `$2` are checked with bcrypt).
