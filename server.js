
require("dotenv").config();
const express = require("express");
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();

app.use(express.json());
app.use(express.static("public"));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

const SECRET = process.env.JWT_SECRET;

function auth(req, res, next) {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Please login" });
  }
}

const route = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// Register
app.post("/api/register", route(async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password || password.length < 8)
    return res.status(400).json({ error: "Invalid details" });

  const hash = await bcrypt.hash(password, 10);

  await pool.query(
    "INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3)",
    [name, email.toLowerCase(), hash]
  );

  res.json({ message: "Registration successful" });
}));

// Login
app.post("/api/login", route(async (req, res) => {
  const { email, password } = req.body;

  const result = await pool.query(
    "SELECT * FROM users WHERE email=$1",
    [email.toLowerCase()]
  );

  const user = result.rows[0];

  if (!user || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ error: "Invalid credentials" });

  const token = jwt.sign(
    { id: user.id },
    SECRET,
    { expiresIn: "1d" }
  );

  res.json({ token, name: user.name });
}));

// Create event
app.post("/api/events", auth, route(async (req, res) => {
  const { name, source, destination, capacity, departure_time } = req.body;

  const result = await pool.query(
    `INSERT INTO events
    (name,source,destination,capacity,departure_time,created_by)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
    [name, source, destination, capacity, departure_time, req.user.id]
  );

  res.json(result.rows[0]);
}));

// List events and available seats
app.get("/api/events", route(async (req, res) => {
  const result = await pool.query(`
    SELECT e.*, capacity
    - COALESCE((SELECT SUM(quantity) FROM holds
      WHERE event_id=e.id AND status='ACTIVE'
      AND expires_at > NOW()),0)
    - COALESCE((SELECT SUM(quantity) FROM bookings
      WHERE event_id=e.id AND status='CONFIRMED'),0)
    AS available
    FROM events e ORDER BY departure_time
  `);

  res.json(result.rows);
}));

// Database transaction helper
async function transaction(fn) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

function fail(message, status = 409) {
  throw Object.assign(new Error(message), { status });
}

// Reserve seats
app.post("/api/holds", auth, route(async (req, res) => {
  const { event_id, quantity } = req.body;

  if (!Number.isInteger(quantity) || quantity < 1)
    return res.status(400).json({ error: "Invalid quantity" });

  const hold = await transaction(async c => {
    const event = await c.query(
      "SELECT * FROM events WHERE id=$1 FOR UPDATE",
      [event_id]
    );

    if (!event.rows.length) fail("Event not found", 404);

    const used = await c.query(`
      SELECT
      COALESCE((SELECT SUM(quantity) FROM holds
      WHERE event_id=$1 AND status='ACTIVE'
      AND expires_at > NOW()),0)
      +
      COALESCE((SELECT SUM(quantity) FROM bookings
      WHERE event_id=$1 AND status='CONFIRMED'),0)
      AS total
    `, [event_id]);

    if (Number(used.rows[0].total) + quantity >
        event.rows[0].capacity)
      fail("Not enough seats");

    const result = await c.query(
      `INSERT INTO holds(user_id,event_id,quantity)
       VALUES($1,$2,$3) RETURNING *`,
      [req.user.id, event_id, quantity]
    );

    return result.rows[0];
  });

  res.json(hold);
}));

// Confirm reservation
app.post("/api/bookings/confirm", auth, route(async (req, res) => {
  const { hold_id, idempotency_key } = req.body;

  if (!hold_id || !idempotency_key)
    fail("Missing confirmation details", 400);

  const booking = await transaction(async c => {
    await c.query(
      "SELECT id FROM users WHERE id=$1 FOR UPDATE",
      [req.user.id]
    );

    const existing = await c.query(
      `SELECT * FROM bookings
       WHERE user_id=$1 AND idempotency_key=$2`,
      [req.user.id, idempotency_key]
    );

    if (existing.rows.length) {
      if (existing.rows[0].hold_id !== hold_id)
        fail("Idempotency key already used");
      return existing.rows[0];
    }

    const h = await c.query(
      `SELECT * FROM holds
       WHERE id=$1 AND user_id=$2`,
      [hold_id, req.user.id]
    );

    if (!h.rows.length) fail("Hold not found", 404);

    await c.query(
      "SELECT id FROM events WHERE id=$1 FOR UPDATE",
      [h.rows[0].event_id]
    );

    const updated = await c.query(
      `UPDATE holds SET status='CONFIRMED'
       WHERE id=$1 AND user_id=$2
       AND status='ACTIVE' AND expires_at > clock_timestamp()
       RETURNING *`,
      [hold_id, req.user.id]
    );

    if (!updated.rows.length)
      fail("Hold expired or unavailable");

    const hold = updated.rows[0];

    const result = await c.query(
      `INSERT INTO bookings
       (user_id,event_id,hold_id,quantity,idempotency_key)
       VALUES($1,$2,$3,$4,$5) RETURNING *`,
      [req.user.id, hold.event_id, hold.id,
       hold.quantity, idempotency_key]
    );

    return result.rows[0];
  });

  res.json(booking);
}));

// Cancel temporary hold
app.delete("/api/holds/:id", auth, route(async (req, res) => {
  const result = await pool.query(
    `UPDATE holds SET status='CANCELLED'
     WHERE id=$1 AND user_id=$2 AND status='ACTIVE'
     RETURNING *`,
    [req.params.id, req.user.id]
  );

  if (!result.rows.length) fail("Active hold not found", 404);

  res.json({ message: "Hold cancelled" });
}));

// Cancel confirmed booking
app.delete("/api/bookings/:id", auth, route(async (req, res) => {
  const result = await pool.query(
    `UPDATE bookings SET status='CANCELLED'
     WHERE id=$1 AND user_id=$2 AND status='CONFIRMED'
     RETURNING *`,
    [req.params.id, req.user.id]
  );

  if (!result.rows.length) fail("Booking not found", 404);

  res.json({ message: "Booking cancelled" });
}));

// Personal booking history
app.get("/api/bookings/mine", auth, route(async (req, res) => {
  const result = await pool.query(
    `SELECT b.*, e.name, e.source, e.destination
     FROM bookings b JOIN events e ON e.id=b.event_id
     WHERE b.user_id=$1 ORDER BY b.created_at DESC`,
    [req.user.id]
  );

  res.json(result.rows);
}));

// Automatic hold expiry
setInterval(async () => {
  try {
    await pool.query(`
      UPDATE holds SET status='EXPIRED'
      WHERE status='ACTIVE' AND expires_at <= NOW()
    `);
  } catch (err) {
    console.error("Expiry check failed");
  }
}, 10000);

// Error handling
app.use((err, req, res, next) => {
  console.error(err.message);

  res.status(err.status || (err.code === "23505" ? 409 : 500))
    .json({
      error: err.status ? err.message :
      err.code === "23505" ? "Duplicate record" : "Server error"
    });
});

app.listen(process.env.PORT || 3000, () => {
  console.log("Smart Event Bus server started");
});
