# computer-workshop

Веб-платформа и Telegram-бот для автоматизации записи клиентов на ремонт компьютерной и офисной техники. Включает клиентское Mini App с offline-режимом, панель управления для мастера, автоматические напоминания за 2 часа до визита и сбор оценок.

**Демо сайта:** [https://computer-workshop-jaqy.onrender.com/](https://computer-workshop-jaqy.onrender.com/)

---

## Скриншоты

### Интерфейс клиента (Telegram-бот)

| Главное меню бота | Выбор услуги | Подтверждение данных записи | Запрос оценки |
| :---: | :---: | :---: | :---: |
| ![Client 1](./screenshots/bot-1.png) | ![Client 2](./screenshots/bot-2.png) | ![Client 3](./screenshots/bot-3.png) | ![Client 4](./screenshots/bot-4.png) |

### Интерфейс клиента (Mini App)

| Главный экран | Выбор услуги | Подтверждение данных записи | Мои записи |
| :---: | :---: | :---: | :---: |
| ![Client 1](./screenshots/client-1.png) | ![Client 2](./screenshots/client-2.png) | ![Client 3](./screenshots/client-3.png) | ![Client 4](./screenshots/client-4.png) |

### Интерфейс мастера

| Новая заявка в боте | Админ-панель (Заявки) | График работы | Статистика мастерской |
| :---: | :---: | :---: | :---: |
| ![Master 1](./screenshots/master-1.png) | ![Master 2](./screenshots/master-2.png) | ![Master 3](./screenshots/master-3.png) | ![Master 4](./screenshots/master-4.png) |

---

## Технологии

![HTML5](https://shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Node.js](https://shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express.js](https://shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![SQLite](https://shields.io/badge/SQLite-07405E?style=for-the-badge&logo=sqlite&logoColor=white)
![Telegram](https://shields.io/badge/Telegram_Bot_&_Mini_Apps-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white)
![Git](https://shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white)
![GitHub](https://shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)
![Render](https://shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)

* **HTML5 / CSS3** — адаптивная вёрстка сайта и интерфейса Mini App
* **JavaScript** — работа с DOM, асинхронные запросы (`fetch`, `async/await`), offline-кэширование (`localStorage`)
* **Node.js + Express** — серверная часть приложения и REST API
* **SQLite (`better-sqlite3`)** — база данных для хранения услуг, заявок, графика работы и оценок
* **Telegram Bot API & Mini Apps SDK** — интерактивный бот, cron-уведомления и встроенное веб-приложение
* **Git, GitHub & Render** — контроль версий и деплой проекта

---

## Установка и запуск

1. **Клонируйте репозиторий:**
   ```bash
   git clone https://github.com/ArtemMurashko/computer-workshop
   cd computer-workshop
   ```

2. **Установите зависимости сервера:**
   ```bash
   cd server
   npm install
   ```

3. **Создайте файл `.env` в папке `server/` и добавьте переменные:**
   ```env
   BOT_TOKEN=ваш_токен_от_BotFather
   MASTER_ID=ваш_telegram_id
   PORT=3000
   ```

4. **Запустите сервер и бота:**
   ```bash
   node server.js
   ```
   После запуска проект доступен по адресу `http://localhost:3000` (бот запускается автоматически внутри того же процесса).

---

## API-документация

### Услуги
* `GET /api/services` — получить список всех услуг
* `GET /api/services/:id` — получить информацию об услуге по ID

### Заявки
* `GET /api/bookings` — получить список всех записей
* `POST /api/bookings` — создать новую запись (с проверкой занятости слота и уведомлением мастера)
* `PATCH /api/bookings/:id` — обновить данные или статус заявки (`new`, `confirmed`, `in_progress`, `done`, `cancelled`)
* `PATCH /api/bookings/:id/status` — изменить статус заявки
* `DELETE /api/bookings/:id` — удалить заявку

### Расписание
* `GET /api/schedule` — получить график работы и заблокированные слоты
* `PUT /api/schedule/:day` — обновить рабочие часы для дня недели (`0–6`)
* `POST /api/schedule/block` — заблокировать слот времени
* `DELETE /api/schedule/block/:id` — снять блокировку со слота

### Статистика и диагностика
* `GET /api/stats` — статистика по заявкам и выручке
* `GET /api/health` — проверка состояния сервера и базы данных

---

## Автор

**Мурашко Артём Александрович**
* **GitHub:** [@ArtemMurashko](https://github.com/ArtemMurashko/)
* **Демо проекта:** [https://computer-workshop-jaqy.onrender.com/](https://computer-workshop-jaqy.onrender.com/)
* **Telegram-бот:** `@comp_master_mric_bot`
* **Telegram:** `@Kako1tolox`