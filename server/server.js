require('dotenv').config();
const express = require('express');
const app = express();
const db = require('./database');
app.use(express.json());
app.use((req, res, next) => {
    console.log(new Date().toISOString(), req.method, req.url);
    next();
});
const PORT = process.env.PORT || 3000;
app.use('/api/services', require('./routes/services'));
app.use('/api/bookings', require('./routes/bookings'));
app.use(express.static('../public'));
app.get('/api/stats', (req, res) => {
    const totalBookings = db.prepare('SELECT COUNT(*) AS count FROM bookings').get().count;
    const byStatus = db.prepare('SELECT status, COUNT(*) AS count FROM bookings GROUP BY status').all();
    const newToday = db.prepare("SELECT COUNT(*) AS count FROM bookings WHERE DATE(created_at) = DATE('now', 'localtime')").get().count;
    const totalRevenue = db.prepare(`
        SELECT COALESCE(SUM(s.price), 0) AS total
        FROM bookings b
        LEFT JOIN services s ON b.service_id = s.id
    `).get().total;
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    res.json({
        totalBookings,
        byStatus,
        newToday,
        totalRevenue,
        _db_tables: tables
    });
});
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        student: 'Мурашко Артём Александрович',
        day: 6
    });
});
app.get('/api/health', (req, res) => {
    try {
        const servicesCount = db.prepare('SELECT COUNT(*) AS cnt FROM services').get().cnt;
        const bookingsCount = db.prepare('SELECT COUNT(*) AS cnt FROM bookings').get().cnt;
        res.json({
            status: 'ok',
            uptime: Math.floor(process.uptime()),
            db_stats: {
                services: servicesCount,
                bookings: bookingsCount,
                total: servicesCount + bookingsCount
            },
            node_version: process.version,
            server_time: new Date().toISOString(),
            _mric_deploy: 'student-Мурашко Артём Александрович-' + new Date().toISOString().slice(0, 10)
        });
    } catch (error) {
        res.status(500).json({
            status: 'error',
            message: error.message
        });
    }
});
app.get('/api/schedule', (req, res) => {
    const days = db.prepare('SELECT * FROM schedule ORDER BY day_of_week ASC').all();
    const blocked = db.prepare('SELECT * FROM blocked_slots ORDER BY slot_date ASC, slot_time ASC').all();
    res.json({ days, blocked });
});
app.put('/api/schedule/:day', (req, res) => {
    const day = Number(req.params.day);
    const { is_working, start_time, end_time } = req.body;
    db.prepare(`
        UPDATE schedule
        SET is_working = ?, start_time = ?, end_time = ?
        WHERE day_of_week = ?
    `).run(is_working ? 1 : 0, start_time || '10:00', end_time || '18:00', day);
    res.json({ success: true });
});
app.post('/api/schedule/block', (req, res) => {
    const { slot_date, slot_time } = req.body;
    if (!slot_date || !slot_time) {
        return res.status(400).json({ error: 'Укажите дату и время' });
    }
    db.prepare('INSERT OR IGNORE INTO blocked_slots (slot_date, slot_time) VALUES (?, ?)').run(slot_date, slot_time);
    res.json({ success: true });
});
app.delete('/api/schedule/block/:id', (req, res) => {
    db.prepare('DELETE FROM blocked_slots WHERE id = ?').run(Number(req.params.id));
    res.json({ success: true });
});
app.listen(PORT, () => console.log(`Сервер запущен на порту ${PORT}`));