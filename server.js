const http = require('http');
const { MongoClient, ObjectId } = require('mongodb');

// 1. ВСТАВЬ СЮДА СВОЮ РАБОЧУЮ ССЫЛКУ ИЗ ATLAS!
const uri = "mongodb+srv://ilgizo:ilgiz12345@cluster0.5qfkhvq.mongodb.net/?appName=Cluster0";

const client = new MongoClient(uri);
let db, usersCollection, postsCollection;

// Вспомогательная функция для ответов
const sendResponse = (res, statusCode, data) => {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
};

// Вспомогательная функция для чтения тела запроса
const getRequestBody = (req) => {
    return new Promise((resolve) => {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => { resolve(body ? JSON.parse(body) : {}); });
    });
};

const server = http.createServer(async (req, res) => {
    const urlParts = req.url.split('/');
    const resource = urlParts[1]; 
    const param = urlParts[2];    

    // ==========================================
    // МАРШРУТ 1: ПОЛЬЗОВАТЕЛИ (/users)
    // ==========================================
    if (resource === 'users') {
        switch (req.method) {
            case 'GET':
                if (param) {
                    // Ищем одного юзера по username
                    const user = await usersCollection.findOne({ username: param });
                    if (user) sendResponse(res, 200, user);
                    else sendResponse(res, 404, { message: "Пользователь не найден" });
                } else {
                    // Получаем всех юзеров
                    const users = await usersCollection.find().toArray();
                    sendResponse(res, 200, users);
                }
                break;

            case 'POST':
                const userBody = await getRequestBody(req);
                if (!userBody.username) return sendResponse(res, 400, { message: "Укажите username" });

                // Проверяем, есть ли уже такой юзер
                const existingUser = await usersCollection.findOne({ username: userBody.username });
                if (existingUser) return sendResponse(res, 400, { message: "Такой юзер уже есть" });

                const newUser = {
                    username: userBody.username,
                    role: userBody.role || "user",
                    posts: [] // Пустой массив для будущих постов в MongoDB!
                };
                
                const result = await usersCollection.insertOne(newUser);
                sendResponse(res, 201, { message: "Юзер создан", id: result.insertedId, user: newUser });
                break;
                
            default:
                sendResponse(res, 405, { message: 'Метод не разрешен' });
        }
    } 
    
    // ==========================================
    // МАРШРУТ 2: ПОСТЫ (/posts)
    // ==========================================
    else if (resource === 'posts') {
        switch (req.method) {
            case 'GET':
                const posts = await postsCollection.find().toArray();
                sendResponse(res, 200, posts);
                break;

            case 'POST':
                const postBody = await getRequestBody(req);
                if (!postBody.author) return sendResponse(res, 400, { message: "Укажите автора (author)" });

                const newPost = {
                    title: postBody.title,
                    price: postBody.price,
                    author: postBody.author,
                    createdAt: new Date()
                };
                
                // 1. Сохраняем пост в коллекцию posts
                const postResult = await postsCollection.insertOne(newPost);
                newPost._id = postResult.insertedId; // Добавляем сгенерированный ID к объекту

                // 2. ГЛАВНАЯ МАГИЯ MongoDB: Обновляем юзера!
                // Находим юзера по имени и "вталкиваем" (push) новый пост в его массив posts
                const updateResult = await usersCollection.updateOne(
                    { username: newPost.author }, 
                    { $push: { posts: newPost } }
                );

                if (updateResult.modifiedCount === 0) {
                    console.log("Внимание: Пост создан, но автор не найден в БД юзеров.");
                }

                sendResponse(res, 201, { message: "Пост создан и привязан к автору!", post: newPost });
                break;

            default:
                sendResponse(res, 405, { message: 'Метод не разрешен' });
        }
    } 
    else {
        sendResponse(res, 404, { message: "Используйте маршруты /users или /posts" });
    }
});

// Функция запуска: сначала БД, потом Сервер
async function startApp() {
    try {
        await client.connect();
        console.log('✅ Успешно подключено к MongoDB Atlas!');

        db = client.db('socialDB'); // Создаем базу данных socialDB
        usersCollection = db.collection('users'); // Коллекция юзеров
        postsCollection = db.collection('posts'); // Коллекция постов

        const PORT = 3000;
        server.listen(PORT, () => {
            console.log(`🚀 Сервер запущен на http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error('❌ Ошибка подключения к БД:', error);
    }
}

startApp();