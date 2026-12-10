require('dotenv').config();
const path = require('path');
const TelegramBot = require('node-telegram-bot-api').default || require('node-telegram-bot-api').TelegramBot || require('node-telegram-bot-api');
const db = require('./database');
const bot = new TelegramBot(process.env.BOT_TOKEN, { polling: true });
const userState = {};
const MASTER_CHAT_ID = process.env.MASTER_CHAT_ID;
const INACTIVITY_TIMEOUT = 5 * 60 * 1000;
const cron = require('node-cron');
function resetInactivityTimer(chatId) {
    if (!userState[chatId]) return;
    if (userState[chatId].timer) clearTimeout(userState[chatId].timer);
    userState[chatId].timer = setTimeout(() => {
        if (userState[chatId]) {
            delete userState[chatId];
            bot.sendMessage(chatId, 'Запись отменена из-за неактивности', {
                reply_markup: { remove_keyboard: true }
            });
        }
    }, INACTIVITY_TIMEOUT);
}
function clearUserState(chatId) {
    if (userState[chatId] && userState[chatId].timer) {
        clearTimeout(userState[chatId].timer);
    }
    delete userState[chatId];
}
function getNext7DaysButtons() {
    const daysOfWeek = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const buttons = [];
    for (let i = 1; i <= 7; i++) {
        const date = new Date();
        date.setDate(date.getDate() + i);
        const dayName = daysOfWeek[date.getDay()];
        const dd = String(date.getDate()).padStart(2, '0');
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const yyyy = date.getFullYear();
        buttons.push([{ text: `${dayName} ${dd}.${mm}`, callback_data: `select_date_${yyyy}-${mm}-${dd}` }]);
    }
    buttons.push([{ text: '◀️ Назад', callback_data: 'back_to_phone' }]);
    return buttons;
}
function getTimeButtons(selectedDate) {
    const allSlots = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
    const bookedRows = db.prepare(`
        SELECT booking_time FROM bookings 
        WHERE booking_date = ? AND status != 'cancelled'
    `).all(selectedDate);
    const bookedTimes = bookedRows.map(r => r.booking_time);
    const availableSlots = allSlots.filter(time => !bookedTimes.includes(time));
    const timeKeyboard = [];
    for (let i = 0; i < availableSlots.length; i += 3) {
        timeKeyboard.push(
            availableSlots.slice(i, i + 3).map(time => ({
                text: `🕒 ${time}`,
                callback_data: `select_time_${time}`
            }))
        );
    }
    timeKeyboard.push([{ text: '◀️ Назад', callback_data: 'back_to_date' }]);
    return timeKeyboard;
}
function sendMainMenu(chatId) {
    clearUserState(chatId);
    bot.sendMessage(chatId, 'Привет! Я бот мастера 🔧', {
        reply_markup: {
            inline_keyboard: [
                [{ text: '📋 Услуги', callback_data: 'services' }],
                [{ text: '📝 Записаться', callback_data: 'book' }],
                [{ text: '📞 Контакты', callback_data: 'contacts' }]
            ]
        }
    });
}
async function askServiceStep(chatId) {
    const services = db.prepare('SELECT * FROM services').all();
    if (services.length === 0) {
        await bot.sendMessage(chatId, 'Список услуг пока пуст.');
        return;
    }
    const serviceButtons = services.map(s => [
        { text: `${s.name} (от ${s.price} BYN)`, callback_data: `select_service_${s.id}` }
    ]);
    serviceButtons.push([{ text: '◀️ Назад', callback_data: 'back_to_main' }]);
    userState[chatId] = { ...userState[chatId], step: 'waiting_service' };
    resetInactivityTimer(chatId);
    await bot.sendMessage(chatId, '🛠 Выберите нужную услугу:', {
        reply_markup: { inline_keyboard: serviceButtons }
    });
}
async function askNameStep(chatId) {
    const service = db.prepare('SELECT * FROM services WHERE id = ?').get(userState[chatId].service_id);
    const serviceName = service ? service.name : 'Выбранная услуга';
    userState[chatId].step = 'waiting_name';
    resetInactivityTimer(chatId);
    await bot.sendMessage(chatId, `✅ Услуга: *${serviceName}*\n\nКак вас зовут?`, {
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: [[{ text: '◀️ Назад', callback_data: 'back_to_service' }]] }
    });
}
async function askPhoneStep(chatId) {
    userState[chatId].step = 'waiting_phone';
    resetInactivityTimer(chatId);
    await bot.sendMessage(chatId, 'Поделитесь номером телефона:', {
        reply_markup: {
            keyboard: [
                [{ text: '📱 Отправить номер телефона', request_contact: true }],
                [{ text: '◀️ Назад' }]
            ],
            resize_keyboard: true,
            one_time_keyboard: true
        }
    });
}
async function askDateStep(chatId) {
    userState[chatId].step = 'waiting_date';
    resetInactivityTimer(chatId);
    await bot.sendMessage(chatId, '📅 Выберите удобную дату:', {
        reply_markup: { inline_keyboard: getNext7DaysButtons() }
    });
}
async function askTimeStep(chatId) {
    const selectedDate = userState[chatId].booking_date;
    const buttons = getTimeButtons(selectedDate);
    if (buttons.length === 1) {
        await bot.sendMessage(chatId, `На *${selectedDate}* все слоты уже заняты. Выберите другую дату:`, {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: getNext7DaysButtons() }
        });
        userState[chatId].step = 'waiting_date';
        return;
    }
    userState[chatId].step = 'waiting_time';
    resetInactivityTimer(chatId);
    await bot.sendMessage(chatId, `📅 Выбрана дата: *${selectedDate}*\n\n🕒 Теперь выберите удобное время:`, {
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: buttons }
    });
}
bot.onText(/\/start/, (msg) => sendMainMenu(msg.chat.id));
bot.onText(/\/help/, (msg) => {
    const helpText = [
        '🛠 *Доступные команды:*',
        '',
        '/start — Главное меню с кнопками',
        '/my\\_bookings — Мои записи на ремонт',
        '/help — Список всех команд бота',
        '/about — Информация о мастере и опыте работы',
        '/mric — Подпись студента MRIC Academy'
    ].join('\n');
    bot.sendMessage(msg.chat.id, helpText, { parse_mode: 'Markdown' });
});
bot.onText(/\/my_bookings/, (msg) => {
    const chatId = msg.chat.id;
    try {
        const rows = db.prepare(`
            SELECT b.*, s.name AS service_name FROM bookings b
            LEFT JOIN services s ON b.service_id = s.id
            WHERE b.telegram_id = ? ORDER BY b.id DESC
        `).all(String(msg.from.id));

        if (rows.length === 0) {
            bot.sendMessage(chatId, '📋 У вас пока нет записей. Нажмите /start, чтобы записаться!');
            return;
        }
        const text = rows.map((b, i) => [
            `*${i + 1}. Заявка #${b.id}* (${b.status})`,
            `🛠 Услуга: ${b.service_name || 'Не указана'}`,
            `📅 Дата и время: ${b.booking_date || '—'} в ${b.booking_time || '—'}`
        ].join('\n')).join('\n\n');

        bot.sendMessage(chatId, `📋 *Ваши записи:*\n\n${text}`, { parse_mode: 'Markdown' });
    } catch (error) {
        console.error('Ошибка /my_bookings:', error);
        bot.sendMessage(chatId, '❌ Не удалось загрузить ваши записи.');
    }
});
bot.onText(/\/about/, (msg) => {
    const photoPath = path.join(__dirname, 'master.jpg');
    const caption = [
        'Мастер: Артём',
        'Опыт: 2 года',
        'Специализация: ремонт и обслуживание ПК, ноутбуков и офисной оргтехники',
        '',
        'Помогаю быстро вернуть технику в рабочее состояние — от чистки системы охлаждения и настройки Windows до сложного ремонта принтеров и заправки картриджей. Работаю аккуратно, объясняю причину поломки простыми словами и даю гарантию на выполненные работы.'
    ].join('\n');
    bot.sendPhoto(msg.chat.id, photoPath, { caption, parse_mode: 'Markdown' });
});
bot.onText(/\/mric/, (msg) => {
    bot.sendMessage(msg.chat.id, 'MRIC Academy | Студент: Мурашко Артём Александрович | День: 11');
});
const MASTER_ID = process.env.MASTER_ID || process.env.MASTER_CHAT_ID;
const WEBAPP_ADMIN_URL = process.env.WEBAPP_ADMIN_URL || 'https://computer-workshop-jaqy.onrender.com/webapp/admin.html';
bot.onText(/\/admin/, (msg) => {
    if (String(msg.from.id) !== String(MASTER_ID)) {
        return bot.sendMessage(msg.chat.id, 'Доступ запрещён');
    }
    bot.sendMessage(msg.chat.id, '🛠 *Панель управления мастера:*\nВыберите раздел или откройте приложение:', {
        parse_mode: 'Markdown',
        reply_markup: {
            inline_keyboard: [
                [{ text: 'Открыть админ Mini App', web_app: { url: WEBAPP_ADMIN_URL } }],
                [{ text: 'Записи на сегодня', callback_data: 'admin_today' }],
                [{ text: 'Все активные заявки', callback_data: 'admin_all' }],
                [{ text: 'Статистика и доход', callback_data: 'admin_stats' }]
            ]
        }
    });
});
const stickerReplies = [
    'Классный стикер! Но давайте лучше займёмся записью 😄',
    'Если вас что-то интересует, дайте знать! 🔧',
    'Отличное настроение! Какую услугу из предложенных мастер может оказать?',
    'Стикер засчитан! Вас интересует диагностика или чистка?',
    'Круто! Если что — нажмите /start, подберём вам услугу 👍',
    'Мастер одобряет этот стикер! 💻✨'
];
bot.on('sticker', (msg) => {
    const randomIndex = Math.floor(Math.random() * stickerReplies.length);
    bot.sendMessage(msg.chat.id, stickerReplies[randomIndex]);
});
bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    if (!msg.text || msg.text.startsWith('/')) return;
    if (msg.text === '◀️ Назад' && userState[chatId] && userState[chatId].step === 'waiting_phone') {
        await bot.sendMessage(chatId, 'Возвращаемся к вводу имени...', { reply_markup: { remove_keyboard: true } });
        await askNameStep(chatId);
        return;
    }
    if (userState[chatId] && userState[chatId].step === 'waiting_name') {
        userState[chatId].client_name = msg.text.trim();
        await askPhoneStep(chatId);
        return;
    }
    if (userState[chatId] && userState[chatId].step === 'waiting_phone') {
        const phoneRegex = /^(\+375|80)\s?\(?\d{2}\)?\s?\d{3}[-\s]?\d{2}[-\s]?\d{2}$/;
        const rawPhone = msg.text.trim();
        if (!phoneRegex.test(rawPhone)) {
            resetInactivityTimer(chatId);
            await bot.sendMessage(chatId, 'Пожалуйста, введите корректный номер телефона (например, `+375291234567`) или нажмите кнопку ниже', {
                parse_mode: 'Markdown'
            });
            return;
        }
        userState[chatId].client_phone = rawPhone;
        await bot.sendMessage(chatId, `✅ Номер ${rawPhone} сохранён!`, {
            reply_markup: { remove_keyboard: true }
        });
        await askDateStep(chatId);
        return;
    }
    if (!userState[chatId] && msg.text.toLowerCase().includes('ремонт')) {
        bot.sendMessage(chatId, '🔧 Нужен ремонт техники? Вы можете записаться прямо сейчас!', {
            reply_markup: {
                inline_keyboard: [
                    [{ text: '📝 Записаться на ремонт', callback_data: 'book' }],
                    [{ text: '📋 Посмотреть цены и услуги', callback_data: 'services' }]
                ]
            }
        });
    }
});
bot.on('contact', async (msg) => {
    const chatId = msg.chat.id;
    if (userState[chatId] && userState[chatId].step === 'waiting_phone') {
        userState[chatId].client_phone = msg.contact.phone_number;
        await bot.sendMessage(chatId, `✅ Номер ${userState[chatId].client_phone} сохранён!`, {
            reply_markup: { remove_keyboard: true }
        });
        await askDateStep(chatId);
    }
});
async function notifyMaster(booking) {
    if (!MASTER_CHAT_ID) return;
    const service = db.prepare('SELECT * FROM services WHERE id = ?').get(booking.service_id);
    const serviceName = service ? service.name : 'Услуга не указана';
    const text = [
        `*Новая заявка #${booking.id}!*`,
        '',
        `*Услуга:* ${serviceName}`,
        `*Клиент:* ${booking.client_name}`,
        `*Телефон:* ${booking.client_phone}`,
        `*Дата:* ${booking.booking_date || '—'}`,
        `*Время:* ${booking.booking_time || '—'}`,
        booking.problem_description ? `*Описание:* ${booking.problem_description}` : ''
    ].filter(Boolean).join('\n');
    try {
        await bot.sendMessage(MASTER_CHAT_ID, text, {
            parse_mode: 'Markdown',
            reply_markup: {
                inline_keyboard: [[
                    { text: '✅ Подтвердить', callback_data: `master_confirm_${booking.id}` },
                    { text: '❌ Отклонить', callback_data: `master_cancel_${booking.id}` }
                ]]
            }
        });
    } catch (error) {
        console.error('Ошибка отправки уведомления мастеру:', error);
    }
}
async function notifyClientStatus(booking) {
    if (!booking || !booking.telegram_id) return;
    const service = db.prepare('SELECT * FROM services WHERE id = ?').get(booking.service_id);
    const serviceName = service ? service.name : 'Услуга';
    let text = '';
    if (booking.status === 'confirmed') {
        text = `Ваша запись подтверждена! Ждём вас ${booking.booking_date || ''} в ${booking.booking_time || ''} (${serviceName}).`;
    } else if (booking.status === 'in_progress') {
        text = `Мастер взял вашу технику в работу (${serviceName}).`;
    } else if (booking.status === 'done') {
        text = `Заказ выполнен (${serviceName})! Можете забирать технику.`;
    } else if (booking.status === 'cancelled') {
        text = 'К сожалению, запись отклонена. Выберите другое время';
    } else {
        return;
    }
    try {
        await bot.sendMessage(booking.telegram_id, text);
    } catch (error) {
        console.error('Ошибка отправки уведомления клиенту:', error);
    }
}
bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    if (query.data === 'services') {
        const services = db.prepare('SELECT * FROM services').all();
        const text = services.length
            ? services.map((s, i) => `${i + 1}. *${s.name}* — от ${s.price} BYN (${s.duration} мин)`).join('\n')
            : 'Список услуг пока пуст!';
        await bot.sendMessage(chatId, `📋 *Наши услуги:*\n\n${text}`, { parse_mode: 'Markdown' });
    }
    if (query.data === 'contacts') {
        await bot.sendMessage(chatId, 'Адрес: г. Могилёв, ул. Первомайская, 10\nТелефон: +375 (29) 123-45-67\nВремя работы: 10:00 – 18:00');
    }
    if (query.data === 'book') {
        userState[chatId] = { telegram_id: String(query.from.id) };
        await askServiceStep(chatId);
    }
    if (query.data === 'back_to_main') sendMainMenu(chatId);
    if (query.data === 'back_to_service' && userState[chatId]) await askServiceStep(chatId);
    if (query.data === 'back_to_phone' && userState[chatId]) await askPhoneStep(chatId);
    if (query.data === 'back_to_date' && userState[chatId]) await askDateStep(chatId);
    if (query.data === 'back_to_time' && userState[chatId]) await askTimeStep(chatId);
    if (query.data.startsWith('select_service_')) {
        const serviceId = Number(query.data.replace('select_service_', ''));
        if (!userState[chatId]) userState[chatId] = { telegram_id: String(query.from.id) };
        userState[chatId].service_id = serviceId;
        await askNameStep(chatId);
    }
    if (query.data.startsWith('select_date_')) {
        if (userState[chatId]) {
            userState[chatId].booking_date = query.data.replace('select_date_', '');
            await askTimeStep(chatId);
        }
    }
    if (query.data.startsWith('select_time_')) {
        if (userState[chatId] && userState[chatId].step === 'waiting_time') {
            userState[chatId].booking_time = query.data.replace('select_time_', '');
            userState[chatId].step = 'confirm';
            resetInactivityTimer(chatId);
            const state = userState[chatId];
            const service = db.prepare('SELECT * FROM services WHERE id = ?').get(state.service_id);
            const summaryText = [
                '*Проверьте данные вашей записи:*',
                '',
                `*Услуга:* ${service ? service.name : 'Услуга не указана'}`,
                `*Имя:* ${state.client_name}`,
                `*Телефон:* ${state.client_phone}`,
                `*Дата:* ${state.booking_date}`,
                `*Время:* ${state.booking_time}`,
                '',
                'Всё верно?'
            ].join('\n');
            await bot.sendMessage(chatId, summaryText, {
                parse_mode: 'Markdown',
                reply_markup: {
                    inline_keyboard: [
                        [
                            { text: '✅ Подтвердить', callback_data: 'confirm_booking' },
                            { text: '❌ Отменить', callback_data: 'cancel_booking' }
                        ],
                        [{ text: '◀️ Назад', callback_data: 'back_to_time' }]
                    ]
                }
            });
        }
    }
    if (query.data === 'confirm_booking') {
        const state = userState[chatId];
        if (!state || state.step !== 'confirm') {
            await bot.sendMessage(chatId, '⚠️ Данные записи устарели. Начните заново через /start');
        } else {
            try {
                const service = db.prepare('SELECT * FROM services WHERE id = ?').get(state.service_id);
                const bookingData = {
                    client_name: state.client_name,
                    client_phone: state.client_phone,
                    service_id: state.service_id,
                    booking_date: state.booking_date,
                    booking_time: state.booking_time,
                    problem_description: 'Запись через Telegram-бота',
                    status: 'new',
                    telegram_id: state.telegram_id || String(query.from.id),
                    _bot_version: 'mric-v12'
                };
                const alreadyBooked = db.prepare(`
                    SELECT id FROM bookings 
                    WHERE booking_date = ? AND booking_time = ? AND status != 'cancelled'
                `).get(state.booking_date, state.booking_time);
                if (alreadyBooked) {
                    await bot.sendMessage(chatId, '⚠️ Упс! Пока вы оформляли заявку, это время уже заняли. Пожалуйста, выберите другое время:');
                    await askTimeStep(chatId);
                    return;
                }                
                const info = db.prepare(`
                    INSERT INTO bookings (client_name, client_phone, service_id, booking_date, booking_time, problem_description, status, telegram_id, _bot_version)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                `).run(
                    bookingData.client_name, bookingData.client_phone, bookingData.service_id,
                    bookingData.booking_date, bookingData.booking_time, bookingData.problem_description,
                    bookingData.status, bookingData.telegram_id, bookingData._bot_version
                );
                await notifyMaster({ id: info.lastInsertRowid, ...bookingData });
                const finalMessage = [
                    '✅ *Вы записаны!*',
                    '',
                    `*Услуга:* ${service ? service.name : 'Услуга не указана'}`,
                    `*Имя:* ${bookingData.client_name}`,
                    `*Телефон:* ${bookingData.client_phone}`,
                    `*Дата:* ${bookingData.booking_date}`,
                    `*Время:* ${bookingData.booking_time}`,
                    '',
                    'Посмотреть все ваши заявки можно командой /my\\_bookings 🔧'
                ].join('\n');
                await bot.sendMessage(chatId, finalMessage, { parse_mode: 'Markdown' });
                clearUserState(chatId);
            } catch (error) {
                console.error('Ошибка сохранения записи:', error);
                await bot.sendMessage(chatId, '❌ Произошла ошибка при сохранении записи.');
            }
        }
    }
    if (query.data === 'cancel_booking') {
        clearUserState(chatId);
        await bot.sendMessage(chatId, '❌ Запись отменена. Если захотите записаться снова — нажмите /start');
    }
    if (query.data.startsWith('master_confirm_') || query.data.startsWith('master_cancel_')) {
        if (String(query.from.id) !== String(MASTER_ID)) {
            await bot.answerCallbackQuery(query.id, { text: 'Доступ запрещён', show_alert: true });
            return;
        }
        if (query.data.startsWith('master_confirm_')) {
            const bookingId = Number(query.data.replace('master_confirm_', ''));
            db.prepare("UPDATE bookings SET status = 'confirmed' WHERE id = ?").run(bookingId);
            const updatedBooking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
            await notifyClientStatus(updatedBooking);
            await bot.sendMessage(chatId, `✅ Заявка #${bookingId} переведена в статус *confirmed*!`, { parse_mode: 'Markdown' });
        } else {
            const bookingId = Number(query.data.replace('master_cancel_', ''));
            db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(bookingId);
            const updatedBooking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
            await notifyClientStatus(updatedBooking);
            await bot.sendMessage(chatId, `❌ Заявка #${bookingId} отклонена (*cancelled*).`, { parse_mode: 'Markdown' });
        }
    }
    if (query.data.startsWith('rate_')) {
        const [, bookingIdStr, ratingStr] = query.data.split('_');
        const bookingId = Number(bookingIdStr);
        const rating = Number(ratingStr);
        db.prepare('UPDATE bookings SET rating = ? WHERE id = ?').run(rating, bookingId);
        await bot.sendMessage(chatId, `Спасибо за вашу оценку (${'⭐'.repeat(rating)})! Нам важно ваше мнение 🔧`);
    }
    if (query.data === 'admin_today' || query.data === 'admin_all' || query.data === 'admin_stats') {
        if (String(query.from.id) !== String(MASTER_ID)) {
            await bot.answerCallbackQuery(query.id, { text: 'Доступ запрещён', show_alert: true });
            return;
        }
        if (query.data === 'admin_today') {
            const nowMinsk = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Minsk' }));
            const todayStr = `${nowMinsk.getFullYear()}-${String(nowMinsk.getMonth() + 1).padStart(2, '0')}-${String(nowMinsk.getDate()).padStart(2, '0')}`;
            const rows = db.prepare(`
                    SELECT b.*, s.name AS service_name 
                    FROM bookings b 
                    LEFT JOIN services s ON b.service_id = s.id 
                    WHERE b.booking_date = ? AND b.status != 'cancelled'
                    ORDER BY b.booking_time ASC
                `).all(todayStr);
            const text = rows.length
                ? rows.map(b => `*${b.booking_time}* — ${b.client_name} (${b.client_phone})\n🛠 ${b.service_name || 'Услуга'} [${b.status}]`).join('\n\n')
                : 'На сегодня записей нет.';

            await bot.sendMessage(chatId, `📅 *Записи на сегодня (${todayStr}):*\n\n${text}`, { parse_mode: 'Markdown' });
        }
        if (query.data === 'admin_all') {
            const rows = db.prepare(`
                    SELECT b.*, s.name AS service_name 
                    FROM bookings b 
                    LEFT JOIN services s ON b.service_id = s.id 
                    WHERE b.status IN ('new', 'confirmed', 'in_progress')
                    ORDER BY b.booking_date ASC, b.booking_time ASC
                `).all();
            const text = rows.length
                ? rows.map(b => `*#${b.id}* | ${b.booking_date} в ${b.booking_time}\n👤 ${b.client_name} (${b.client_phone})\n🛠 ${b.service_name || 'Услуга'} — _${b.status}_`).join('\n\n')
                : 'Активных заявок сейчас нет.';

            await bot.sendMessage(chatId, `📋 *Все активные заявки:*\n\n${text}`, { parse_mode: 'Markdown' });
        }
        if (query.data === 'admin_stats') {
            const totalDone = db.prepare("SELECT COUNT(*) AS cnt FROM bookings WHERE status = 'done'").get().cnt;
            const totalIncome = db.prepare(`
                    SELECT SUM(s.price) AS sum 
                    FROM bookings b 
                    JOIN services s ON b.service_id = s.id 
                    WHERE b.status = 'done'
                `).get().sum || 0;
            const avgRatingRow = db.prepare("SELECT AVG(rating) AS avg FROM bookings WHERE rating IS NOT NULL").get();
            const avgRating = avgRatingRow && avgRatingRow.avg ? Number(avgRatingRow.avg).toFixed(1) : 'нет оценок';
            const statsText = [
                '📊 *Общая статистика мастерской:*',
                '',
                `✅ Выполнено заказов: *${totalDone}*`,
                `💰 Общий доход (по выполненным): *${totalIncome} BYN*`,
                `⭐ Средний рейтинг: *${avgRating}*`
            ].join('\n');
            await bot.sendMessage(chatId, statsText, { parse_mode: 'Markdown' });
        }
    }
    await bot.answerCallbackQuery(query.id);
});
cron.schedule('*/30 * * * *', async () => {
    try {
        const nowMinsk = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Minsk' }));
        const targetTime = new Date(nowMinsk.getTime() + 2 * 60 * 60 * 1000);
        const yyyy = targetTime.getFullYear();
        const mm = String(targetTime.getMonth() + 1).padStart(2, '0');
        const dd = String(targetTime.getDate()).padStart(2, '0');
        const targetDate = `${yyyy}-${mm}-${dd}`;
        const hhPadded = String(targetTime.getHours()).padStart(2, '0');
        const hhRaw = String(targetTime.getHours());
        const min = targetTime.getMinutes() < 30 ? '00' : '30';
        const timePadded = `${hhPadded}:${min}`;
        const timeRaw = `${hhRaw}:${min}`;
        const bookingsToRemind = db.prepare(`
            SELECT b.*, s.name AS service_name
            FROM bookings b
            LEFT JOIN services s ON b.service_id = s.id
            WHERE b.booking_date = ?
              AND (b.booking_time = ? OR b.booking_time = ?)
              AND b.status = 'confirmed'
              AND (b.reminded = 0 OR b.reminded IS NULL)
        `).all(targetDate, timePadded, timeRaw);
        const markReminded = db.prepare('UPDATE bookings SET reminded = 1 WHERE id = ?');
        for (const booking of bookingsToRemind) {
            if (booking.telegram_id) {
                const text = [
                    '*Напоминание о записи!*',
                    '',
                    `Через 2 часа (${booking.booking_time}) ждём вас на услугу: *${booking.service_name || 'Ремонт техники'}*.`,
                    'Адрес: г. Могилёв, ул. Первомайская, 10'
                ].join('\n');

                await bot.sendMessage(booking.telegram_id, text, { parse_mode: 'Markdown' });
            }
            markReminded.run(booking.id);
        }
    } catch (error) {
        console.error('Ошибка в cron-задаче напоминания за 2 часа:', error);
    }
});
cron.schedule('0 * * * *', async () => {
    try {
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const completedBookings = db.prepare(`
            SELECT * FROM bookings
            WHERE status = 'done'
              AND rating IS NULL
              AND (review_requested = 0 OR review_requested IS NULL)
              AND (booking_date >= ? OR created_at >= datetime('now', '-24 hours'))
        `).all(yesterday);
        const markRequested = db.prepare('UPDATE bookings SET review_requested = 1 WHERE id = ?');
        for (const booking of completedBookings) {
            if (booking.telegram_id) {
                await bot.sendMessage(booking.telegram_id, 'Как прошёл ремонт? Оцените от 1 до 5', {
                    reply_markup: {
                        inline_keyboard: [[
                            { text: '⭐ 1', callback_data: `rate_${booking.id}_1` },
                            { text: '⭐ 2', callback_data: `rate_${booking.id}_2` },
                            { text: '⭐ 3', callback_data: `rate_${booking.id}_3` },
                            { text: '⭐ 4', callback_data: `rate_${booking.id}_4` },
                            { text: '⭐ 5', callback_data: `rate_${booking.id}_5` }
                        ]]
                    }
                });
            }
            markRequested.run(booking.id);
        }
    } catch (error) {
        console.error('Ошибка в cron-задаче запроса отзыва:', error);
    }
});
cron.schedule('0 8 * * *', async () => {
    if (!MASTER_CHAT_ID) return;
    try {
        const nowMinsk = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Minsk' }));
        const yyyy = nowMinsk.getFullYear();
        const mm = String(nowMinsk.getMonth() + 1).padStart(2, '0');
        const dd = String(nowMinsk.getDate()).padStart(2, '0');
        const todayStr = `${yyyy}-${mm}-${dd}`;
        const displayDate = `${dd}.${mm}.${yyyy}`;
        const todayBookings = db.prepare(`
            SELECT b.*, s.price
            FROM bookings b
            LEFT JOIN services s ON b.service_id = s.id
            WHERE b.booking_date = ? AND b.status != 'cancelled'
            ORDER BY b.booking_time ASC
        `).all(todayStr);
        const count = todayBookings.length;
        const firstTime = count > 0 && todayBookings[0].booking_time ? todayBookings[0].booking_time : '—';
        const expectedIncome = todayBookings.reduce((sum, b) => sum + (Number(b.price) || 0), 0);
        const weekAgo = new Date(nowMinsk.getTime() - 7 * 24 * 60 * 60 * 1000);
        const weekAgoStr = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, '0')}-${String(weekAgo.getDate()).padStart(2, '0')}`;
        const ratingRow = db.prepare(`
            SELECT AVG(rating) AS avg_rating
            FROM bookings
            WHERE rating IS NOT NULL
              AND (booking_date >= ? OR created_at >= datetime('now', '-7 days'))
        `).get(weekAgoStr);
        const avgRating = ratingRow && ratingRow.avg_rating
            ? Number(ratingRow.avg_rating).toFixed(1)
            : 'нет оценок';
        const summaryText = [
            `📊 Сводка на ${displayDate}:`,
            `📋 Записей на сегодня: ${count}`,
            `⏰ Первая запись в ${firstTime}`,
            `💰 Ожидаемый доход: ${expectedIncome} BYN`,
            `⭐ Средняя оценка за неделю: ${avgRating}`,
            '_v: mric-17'
        ].join('\n');
        await bot.sendMessage(MASTER_CHAT_ID, summaryText);
    } catch (error) {
        console.error('Ошибка отправки утренней сводки:', error);
    }
}, {
    timezone: 'Europe/Minsk'
})
module.exports = { bot, notifyMaster, notifyClientStatus };