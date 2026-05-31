function showToast(message, duration = 3000) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.style.display = 'block';
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toast.style.display = 'none'; }, duration);
}

function showModal(id) {
    document.getElementById('modal-overlay').style.display = 'flex';
    document.querySelectorAll('.modal').forEach(m => m.style.display = 'none');
    document.getElementById(id).style.display = 'block';
}

function closeModal() {
    document.getElementById('modal-overlay').style.display = 'none';
    document.querySelectorAll('.modal').forEach(m => m.style.display = 'none');
}

document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-overlay')) closeModal();
});

function showMenu() {
    const menu = document.getElementById('sidebar-menu');
    menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
}

function hideMenu() {
    document.getElementById('sidebar-menu').style.display = 'none';
}

document.addEventListener('click', (e) => {
    const menu = document.getElementById('sidebar-menu');
    if (menu && !menu.contains(e.target) && !e.target.closest('[onclick="showMenu()"]')) {
        menu.style.display = 'none';
    }
});

function showChatInfo() {
    showToast('Информация о чате — в разработке 🚧');
}

function openDonate() {
    hideMenu();
    window.open('https://www.donationalerts.com/r/placeholder', '_blank');
}

function logout() {
    disconnectWebSocket();
    api.clearToken();
    window.currentUser = null;
    document.getElementById('main-screen').classList.remove('active');
    document.getElementById('auth-screen').classList.add('active');
    showLogin();
    document.getElementById('chats-list').innerHTML = '';
}

// Helpers
function escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function getInitials(name) {
    if (!name) return '?';
    return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

function formatTime(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    if (isToday) {
        return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

function formatFileSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return bytes + ' Б';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' КБ';
    return (bytes / 1024 / 1024).toFixed(1) + ' МБ';
}

function getMessageTypeLabel(type) {
    const labels = {
        image: '🖼 Фото', video: '🎬 Видео',
        audio: '🎵 Аудио', voice: '🎤 Голосовое',
        file: '📁 Файл', sticker: '😊 Стикер'
    };
    return labels[type] || '📎 Медиа';
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeModal();
        closeAllPopups();
        hideStickerPicker();
    }
});