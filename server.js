/**
 * server.js — Production server for the Streamer Control Center frontend.
 * Serves the Vite build (dist/) and handles SPA routing fallback.
 */
const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Serve static files from the Vite build output
app.use(express.static(path.join(__dirname, 'dist')));

// SPA fallback — all routes return index.html so React Router works
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🎮 Streamer Control Center running on port ${PORT}\n`);
});
