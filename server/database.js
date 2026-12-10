const Database = require('better-sqlite3');
const path = require('path');
const db = new Database(path.join(__dirname, 'master.db'));
db.pragma('foreign_keys = ON');
db.exec(`
    CREATE TABLE IF NOT EXISTS services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        price INTEGER,
        duration INTEGER,
        description TEXT,
        popular INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_name TEXT NOT NULL,
        client_phone TEXT NOT NULL,
        service_id INTEGER,
        booking_date TEXT,
        booking_time TEXT,
        problem_description TEXT,
        status TEXT DEFAULT 'new',
        telegram_id TEXT,
        _bot_version TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (service_id) REFERENCES services(id)
    );
`);
try { db.exec("ALTER TABLE services ADD COLUMN description TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE services ADD COLUMN popular INTEGER DEFAULT 0"); } catch (e) {}
try { db.exec("ALTER TABLE bookings ADD COLUMN telegram_id TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE bookings ADD COLUMN _bot_version TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE bookings ADD COLUMN reminded INTEGER DEFAULT 0"); } catch (e) {}
try { db.exec("ALTER TABLE bookings ADD COLUMN rating INTEGER"); } catch (e) {}
try { db.exec("ALTER TABLE bookings ADD COLUMN review_requested INTEGER DEFAULT 0"); } catch (e) {}
const count = db.prepare('SELECT COUNT(*) AS cnt FROM services').get().cnt;
if (count === 0) {
    const insertService = db.prepare(`
        INSERT INTO services (name, price, duration, description, popular)
        VALUES (?, ?, ?, ?, ?)
    `);
    insertService.run(
        'Чистка и обслуживание ноутбуков',
        40,
        60,
        'Полная разборка, удаление пыли из системы охлаждения и замена термопасты. Избавлю от перегрева, шума вентиляторов и тормозов в работе.',
        1
    );
    insertService.run(
        'Установка Windows и программ',
        45,
        180,
        'Чистая установка операционной системы, настройка всех драйверов и базового пакета офисных программ. Сохраню ваши личные файлы перед переустановкой.',
        1
    );
    insertService.run(
        'Ремонт компьютеров и чистка',
        30,
        30,
        'Диагностика неисправностей, замена комплектующих или их восстановление. Диагностика и чистка отдельных комплектующих ПК',
        0
    );
    insertService.run(
        'Заправка лазерных картриджей',
        20,
        25,
        'Аккуратная очистка бункера от отработки и заправка качественным тонером для чёткой печати без полос и пятен. Работаю с популярными моделями HP, Canon, Samsung и Brother.',
        0
    );
    insertService.run(
        'Ремонт принтеров и МФУ',
        50,
        45,
        'Устранение проблем с захватом и замятием бумаги, замена термоплёнки, роликов и прошивка аппаратов. Верну вашу оргтехнику в строй в кратчайшие сроки.',
        0
    );
    insertService.run(
        'Окшарум-апгрейд',
        120,
        60,
        'Сборка ПК или замена старых комплектующих. Ускорение старых ПК с помощью установки SSD-накопителей. Помогу подобрать детали под ваш бюджет.',
        0
    );
}
db.exec(`
    CREATE TABLE IF NOT EXISTS schedule (
        day_of_week INTEGER PRIMARY KEY, -- 0 (Вс) .. 6 (Сб)
        is_working INTEGER DEFAULT 1,
        start_time TEXT DEFAULT '10:00',
        end_time TEXT DEFAULT '18:00'
    );
    CREATE TABLE IF NOT EXISTS blocked_slots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slot_date TEXT NOT NULL,
        slot_time TEXT NOT NULL,
        UNIQUE(slot_date, slot_time)
    );
`);
const schedCount = db.prepare('SELECT COUNT(*) AS cnt FROM schedule').get().cnt;
if (schedCount === 0) {
    const insSched = db.prepare('INSERT INTO schedule (day_of_week, is_working, start_time, end_time) VALUES (?, ?, ?, ?)');
    for (let d = 0; d <= 6; d++) {
        insSched.run(d, d === 0 ? 0 : 1, '10:00', '18:00');
    }
}
module.exports = db;