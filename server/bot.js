require('dotenv').config();
const path = require('path');
const TelegramBot = require('node-telegram-bot-api').default || require('node-telegram-bot-api').TelegramBot || require('node-telegram-bot-api');
const db = require('./database');
const bot = new TelegramBot(process.env.BOT_TOKEN, { polling: true });
bot.onText(/\/start/, (msg) => {
    bot.sendMessage(msg.chat.id, 'Привет! Я бот мастера 🔧', {
        reply_markup: {
            inline_keyboard: [
                [{ text: '📋 Услуги', callback_data: 'services' }],
                [{ text: '📝 Записаться', callback_data: 'book' }],
                [{ text: '📞 Контакты', callback_data: 'contacts' }]
            ]
        }
    });
});
bot.onText(/\/help/, (msg) => {
    const helpText = [
        '🛠 *Доступные команды:*',
        '',
        '/start — Главное меню с кнопками',
        '/help — Список всех команд бота',
        '/about — Информация о мастере и опыте работы',
        '/mric — Подпись студента MRIC Academy'
    ].join('\n');
    bot.sendMessage(msg.chat.id, helpText, { parse_mode: 'Markdown' });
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
    bot.sendPhoto(msg.chat.id, photoPath, {
        caption: caption,
        parse_mode: 'Markdown'
    });
});
const stickerReplies = [
    'Классный стикер! Но давайте лучше займёмся записью 😄',
    'Если вас что-то интерисует, дайте знать! 🔧',
    'Отличное настроение! Какую услугу из предложенных мастер может оказать?',
    'Стикер засчитан! Вас интересует диагностика или чистка?',
    'Круто! Если что — нажмите /start, подберём вам услугу 👍',
    'Мастер одобряет этот стикер! 💻✨'
];
bot.on('sticker', (msg) => {
    const randomIndex = Math.floor(Math.random() * stickerReplies.length);
    bot.sendMessage(msg.chat.id, stickerReplies[randomIndex]);
});
bot.on('message', (msg) => {
    if (!msg.text || msg.text.startsWith('/')) return;
    if (msg.text.toLowerCase().includes('ремонт')) {
        bot.sendMessage(msg.chat.id, '🔧 Нужен ремонт техники? Вы можете записаться прямо сейчас!', {
            reply_markup: {
                inline_keyboard: [
                    [{ text: '📝 Записаться на ремонт', callback_data: 'book' }],
                    [{ text: '📋 Посмотреть цены и услуги', callback_data: 'services' }]
                ]
            }
        });
    }
});
bot.onText(/\/mric/, (msg) => {
    bot.sendMessage(msg.chat.id, 'MRIC Academy | Студент: Мурашко Артём Александрович | День: 11');
});
bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    if (query.data === 'services') {
        try {
            const services = db.prepare('SELECT * FROM services').all();
            if (services.length === 0) {
                await bot.sendMessage(chatId, 'Список услуг пока пуст!');
            } else {
                const text = services
                    .map((s, i) => `${i + 1}. *${s.name}* — от ${s.price} BYN (${s.duration} мин)`)
                    .join('\n');
                await bot.sendMessage(chatId, `📋 *Наши услуги:*\n\n${text}`, { parse_mode: 'Markdown' });
            }
        } catch (error) {
            console.error('Ошибка чтения услуг:', error);
            await bot.sendMessage(chatId, '❌ Не удалось загрузить список услуг.');
        }
    }
    if (query.data === 'contacts') {
        await bot.sendMessage(chatId, '📍 Адрес: г. Могилёв, ул. Первомайская, 10\n📞 Телефон: +375 (29) 123-45-67\n🕒 Время работы: 09:00 – 19:00');
    }
    if (query.data === 'book') {
        await bot.sendMessage(chatId, '📝 Чтобы записаться на ремонт, заполните форму на нашем сайте.');
    }
    await bot.answerCallbackQuery(query.id);
});
