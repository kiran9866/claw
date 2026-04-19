// db.js — SQLite setup and query helpers for the Claw backend.
// Uses better-sqlite3 (synchronous, no callback ceremony).

import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';

// DB location is env-driven so hosts (Render, Fly, etc.) can point it at a
// mounted persistent disk. Defaults to a local file for zero-config dev.
export const DB_PATH = process.env.DB_PATH || './claw.db';

// Ensure the parent directory exists (matters for mounted disks like
// /opt/render/project/src/data/claw.db, and for any nested local path).
const parentDir = path.dirname(path.resolve(DB_PATH));
if (!fs.existsSync(parentDir)) fs.mkdirSync(parentDir, { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS contacts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    email       TEXT NOT NULL,
    pet         TEXT,
    service     TEXT,
    message     TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    name           TEXT NOT NULL,
    email          TEXT NOT NULL,
    pet            TEXT,
    service        TEXT NOT NULL,
    preferred_date TEXT,
    notes          TEXT,
    status         TEXT NOT NULL DEFAULT 'requested',
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_contacts_created
    ON contacts(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_appointments_created
    ON appointments(created_at DESC);
`);

// Prepared statements
const stmts = {
  insertContact: db.prepare(`
    INSERT INTO contacts (name, email, pet, service, message)
    VALUES (@name, @email, @pet, @service, @message)
  `),
  insertAppointment: db.prepare(`
    INSERT INTO appointments (name, email, pet, service, preferred_date, notes)
    VALUES (@name, @email, @pet, @service, @preferred_date, @notes)
  `),
  listContacts: db.prepare(`
    SELECT id, name, email, pet, service, message, created_at
    FROM contacts ORDER BY created_at DESC LIMIT 500
  `),
  listAppointments: db.prepare(`
    SELECT id, name, email, pet, service, preferred_date, notes, status, created_at
    FROM appointments ORDER BY created_at DESC LIMIT 500
  `),
};

export function insertContact({ name, email, pet, service, message }) {
  const result = stmts.insertContact.run({
    name,
    email,
    pet: pet || null,
    service: service || null,
    message: message || null,
  });
  return result.lastInsertRowid;
}

export function insertAppointment({ name, email, pet, service, preferred_date, notes }) {
  const result = stmts.insertAppointment.run({
    name,
    email,
    pet: pet || null,
    service,
    preferred_date: preferred_date || null,
    notes: notes || null,
  });
  return result.lastInsertRowid;
}

export function listContacts() {
  return stmts.listContacts.all();
}

export function listAppointments() {
  return stmts.listAppointments.all();
}
