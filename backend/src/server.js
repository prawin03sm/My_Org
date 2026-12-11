import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { pool } from './db.js';
import { requireOwner } from './auth.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 4000);
const uploadDir = path.resolve(here, '../uploads');
const imageTypes = new Set(['image/jpeg','image/png','image/webp','image/gif']);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '100kb' }));
app.use('/uploads', express.static(uploadDir, { maxAge: '1d' }));
app.use('/api/inquiries', rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false }));

const storage = multer.diskStorage({
  destination: (_req, _file, done) => done(null, uploadDir),
  filename: (_req, file, done) => done(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
});
const imageUpload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, done) => imageTypes.has(file.mimetype) ? done(null, true) : done(new Error('Choose a PNG, JPG, WEBP, or GIF image.'))
});

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/api/portfolio', async (_req, res, next) => {
  try {
    const [items] = await pool.execute('SELECT id, title, category, image_url AS image, created_at AS createdAt FROM portfolio_items ORDER BY created_at DESC');
    res.json({ studioName: 'Pravya Boutique', tagline: 'Made for the moments that matter.', intro: 'Thoughtful tailoring, considered details, and clothes that feel like you.', items });
  } catch (error) { next(error); }
});

app.post('/api/inquiries', async (req, res, next) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim();
  const mobile = String(req.body.mobile || '').trim();
  const message = String(req.body.message || '').trim();
  if (name.length < 2 || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !/^\+?[0-9\s().-]{7,20}$/.test(mobile) || message.length > 1000) {
    return res.status(400).json({ error: 'Please enter a valid name, mobile number, and email address.' });
  }
  try {
    const [result] = await pool.execute('INSERT INTO inquiries (name, email, mobile, message) VALUES (?, ?, ?, ?)', [name, email, mobile, message || null]);
    const inquiry = { id: result.insertId, name, email, mobile, message };
    if (process.env.SMTP_HOST && process.env.OWNER_EMAIL) {
      try {
        const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: Number(process.env.SMTP_PORT) === 465, auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined });
        await transporter.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to: process.env.OWNER_EMAIL, subject: `New boutique inquiry from ${name}`, text: `Name: ${name}\nMobile: ${mobile}\nEmail: ${email}\nMessage: ${message || 'No message'}` });
      } catch (mailError) { console.error('Inquiry saved, but owner email failed:', mailError.message); }
    }
    res.status(201).json({ ok: true, message: 'Your note is on its way. We’ll be in touch soon.', inquiryId: inquiry.id });
  } catch (error) { next(error); }
});

app.post('/api/owner/login', async (req, res) => {
  const password = String(req.body.password || '');
  const configured = process.env.OWNER_PASSWORD;
  if (!configured || !process.env.JWT_SECRET) return res.status(503).json({ error: 'Owner login is not configured on the server.' });
  const matches = configured.startsWith('$2') ? await bcrypt.compare(password, configured) : password === configured;
  if (!matches) return res.status(401).json({ error: 'That password didn’t work. Please try again.' });
  const token = jwt.sign({ role: 'owner' }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.json({ token });
});

app.get('/api/owner/inquiries', requireOwner, async (_req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT id, name, email, mobile, message, status, created_at AS createdAt FROM inquiries ORDER BY created_at DESC');
    res.json(rows);
  } catch (error) { next(error); }
});
app.patch('/api/owner/inquiries/:id', requireOwner, async (req, res, next) => {
  try {
    const [result] = await pool.execute("UPDATE inquiries SET status = IF(status = 'new', 'contacted', 'new') WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Inquiry not found.' });
    res.json({ ok: true });
  } catch (error) { next(error); }
});
app.post('/api/owner/portfolio', requireOwner, imageUpload.single('image'), async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'Choose an image to upload.' });
  const title = String(req.body.title || '').trim();
  const category = String(req.body.category || '').trim();
  if (title.length < 2 || title.length > 100 || category.length > 60) {
    return res.status(400).json({ error: 'Enter a title under 100 characters and a category under 60 characters.' });
  }
  try {
    const imageUrl = `/uploads/${req.file.filename}`;
    const [result] = await pool.execute('INSERT INTO portfolio_items (title, category, image_url) VALUES (?, ?, ?)', [title, category || 'Made to measure', imageUrl]);
    res.status(201).json({ id: result.insertId, title, category: category || 'Made to measure', image: imageUrl });
  } catch (error) { next(error); }
});
app.delete('/api/owner/portfolio/:id', requireOwner, async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT image_url FROM portfolio_items WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Portfolio item not found.' });
    await pool.execute('DELETE FROM portfolio_items WHERE id = ?', [req.params.id]);
    const filename = path.basename(rows[0].image_url);
    const fs = await import('node:fs/promises');
    await fs.unlink(path.join(uploadDir, filename)).catch(() => {});
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Images must be smaller than 8 MB.' });
  if (error.message?.startsWith('Choose a PNG')) return res.status(400).json({ error: error.message });
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

try {
  await pool.query('SELECT 1');
  app.listen(port, () => console.log(`Boutique API listening on http://localhost:${port}`));
} catch (error) {
  console.error('Could not connect to MySQL. Check backend/.env and run database/schema.sql.', error.message);
  process.exit(1);
}
