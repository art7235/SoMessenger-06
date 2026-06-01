window.currentChatId = null;
window.currentChatMembers = [];
let chatsList = [];

async function loadChats() {
    try {
        const [chats, channels] = await Promise.all([
            api.getChats().catch(() => []),
            loadChannelsList().catch(() => [])
        ]);
        const channelItems = channels.map(c => ({ ...c, _isChannel: true }));
        chatsList = [...chats, ...channelItems];
        renderChatsList();
    } catch (e) {}
}

function renderChatsList() {
    const container = document.getElementById('chats-list');
    container.innerHTML = '';
    if (chatsList.length === 0) {
        container.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-muted)">Нет чатов</div>';
        return;
    }
    chatsList.forEach(chat => container.appendChild(createChatItem(chat)));
}

function createChatItem(chat) {
    const div = document.createElement('div');
    div.className = 'chat-item';
    div.dataset.chatId = chat.id;
    div.dataset.isChannel = chat._isChannel ? '1' : '0';

    let preview = '';
    if (chat._isChannel) preview = chat.description || 'Канал';
    else if (chat.last_message) {
        if (chat.last_message.message_type === 'sticker') preview = '😊 Стикер';
        else preview = chat.last_message.content || getMessageTypeLabel(chat.last_message.message_type);
    }

    div.innerHTML = `
        <div class="chat-item-avatar-wrap">
            ${chat.avatar_url ? `<img src="${chat.avatar_url}" class="chat-item-img">` : `<div class="chat-avatar-placeholder">${getInitials(chat.name)}</div>`}
        </div>
        <div class="chat-item-info">
            <div class="chat-item-header">
                <span class="chat-item-name">${chat._isChannel ? '📢 ' : ''}${escapeHtml(chat.name)}</span>
                <span class="chat-item-time">${chat.last_message ? formatTime(chat.last_message.created_at) : ''}</span>
            </div>
            <div class="chat-item-preview">${escapeHtml(preview)}</div>
        </div>`;
    div.addEventListener('click', () => chat._isChannel ? openChannel(chat.id) : openChat(chat));
    return div;
}

async function openChat(chat) {
    window.currentChatId = chat.id;
    if (typeof currentChannelId !== 'undefined') currentChannelId = null;
    
    document.getElementById('input-area').style.display = 'flex';
    document.getElementById('join-bar').style.display = 'none';
    document.getElementById('welcome-screen').style.display = 'none';
    document.getElementById('active-chat').style.display = 'flex';
    document.getElementById('chat-title').textContent = chat.name;
    document.getElementById('chat-avatar').src = chat.avatar_url || '';
    
    document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
    const item = document.querySelector(`[data-chat-id="${chat.id}"][data-is-channel="0"]`);
    if (item) item.classList.add('active');
    
    await loadMessages(chat.id);
}

function closeChat() {
    window.currentChatId = null;
    document.getElementById('active-chat').style.display = 'none';
    document.getElementById('welcome-screen').style.display = 'flex';
}

async function searchUsers(q) {
    try {
        const [users, channels] = await Promise.all([api.searchUsers(q), api.searchChannels(q)]);
        const container = document.getElementById('search-results');
        container.innerHTML = '';
        channels.forEach(c => {
            const el = document.createElement('div');
            el.className = 'search-result-item';
            el.innerHTML = `<b>📢 ${escapeHtml(c.name)}</b>`;
            el.onclick = () => { openChannel(c.id); container.innerHTML = ''; };
            container.appendChild(el);
        });
        users.forEach(u => {
            const el = document.createElement('div');
            el.className = 'search-result-item';
            el.innerHTML = escapeHtml(u.display_name);
            el.onclick = () => { startPrivateChat(u); container.innerHTML = ''; };
            container.appendChild(el);
        });
    } catch (e) {}
}

async function startPrivateChat(u) {
    const res = await api.createPrivateChat(u.id);
    await loadChats();
    const chat = chatsList.find(c => c.id === res.chat_id);
    if (chat) openChat(chat);
}
