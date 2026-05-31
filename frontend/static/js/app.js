window.currentUser = null;

async function init() {
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');

    if (token && savedUser) {
        try {
            api.setToken(token);
            const user = await api.getMe();
            window.currentUser = user;
            localStorage.setItem('user', JSON.stringify(user));
            startApp(user);
        } catch (e) {
            api.clearToken();
            showAuthScreen();
        }
    } else {
        showAuthScreen();
    }
}

function showAuthScreen() {
    document.getElementById('auth-screen').classList.add('active');
    document.getElementById('main-screen').classList.remove('active');
}

async function startApp(user) {
    window.currentUser = user;

    document.getElementById('auth-screen').classList.remove('active');
    document.getElementById('main-screen').classList.add('active');

    // Сбрасываем UI
    document.getElementById('active-chat').style.display = 'none';
    document.getElementById('channel-view').style.display = 'none';
    document.getElementById('welcome-screen').style.display = 'flex';

    await loadChats();

    connectWebSocket();

    console.log(`✅ Добро пожаловать, ${user.display_name}!`);
}

// Запуск после загрузки всех скриптов
document.addEventListener('DOMContentLoaded', () => {
    init();
});