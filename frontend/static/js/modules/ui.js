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

async function showChatInfo() {
    let data;
    let type; // 'chat' or 'channel'
    let isOwner = false;

    if (window.currentChatId) {
        // Find chat in list
        const chat = chatsList.find(c => c.id === window.currentChatId && !c._isChannel);
        if (!chat) return;
        data = chat;
        type = 'chat';
        isOwner = chat.is_group; // Members can change avatar for now, or you can check creator_id
    } else if (currentChannelId) {
        data = await api.getChannel(currentChannelId);
        type = 'channel';
        isOwner = data.is_owner;
    } else {
        return;
    }

    document.getElementById('info-title').textContent = type === 'chat' ? 'Группа' : 'Канал';
    document.getElementById('info-name').textContent = data.name;
    document.getElementById('info-desc').textContent = data.description || '';
    document.getElementById('info-avatar').src = data.avatar_url || '';
    
    document.getElementById('info-avatar-edit').style.display = isOwner ? 'flex' : 'none';
    
    let extra = '';
    if (type === 'channel') extra = `${data.subscribers_count} подписчиков`;
    document.getElementById('info-extra').textContent = extra;

    showModal('modal-info');
}

async function uploadInfoAvatar(input) {
    const file = input.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
        let res;
        if (window.currentChatId) {
            res = await api.uploadChatAvatar(window.currentChatId, formData);
        } else if (currentChannelId) {
            res = await api.uploadChannelAvatar(currentChannelId, formData);
        }
        document.getElementById('info-avatar').src = res.avatar_url;
        showToast('Аватар обновлен');
        loadChats(); // Refresh sidebar
    } catch (e) {
        showToast('Ошибка загрузки: ' + e.message);
    }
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