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
    } catch (e) {
        console.error('Ошибка загрузки:', e);
    }
}

function renderChatsList() {
    const container = document.getElementById('chats-list');
    container.innerHTML = '';

    if (chatsList.length === 0) {
        container.innerHTML = `
            <div style="padding:40px 20px;text-align:center;color:var(--text-muted)">
                <div style="font-size:48px;margin-bottom:12px">💬</div>
                <p>Нет чатов. Найдите пользователя!</p>
            </div>`;
        return;
    }

    chatsList.forEach(chat => {
        const item = createChatItem(chat);
        container.appendChild(item);
    });
}

function createChatItem(chat) {
    const div = document.createElement('div');
    div.className = 'chat-item';
    div.dataset.chatId = chat.id;
    div.dataset.isChannel = chat._isChannel ? '1' : '0';

    let avatarHtml;
    if (chat._isChannel) {
        avatarHtml = chat.avatar_url
            ? `<img src="${chat.avatar_url}" alt="" class="chat-item-img">`
            : `<div class="chat-avatar-placeholder">📢</div>`;
    } else {
        avatarHtml = chat.avatar_url
            ? `<img src="${chat.avatar_url}" alt="" class="chat-item-img">`
            : `<div class="chat-avatar-placeholder">${getInitials(chat.name)}</div>`;
    }

    const onlineHtml = (!chat.is_group && !chat._isChannel && chat.other_user_online)
        ? '<div class="online-indicator"></div>' : '';

    let preview = '';
    if (chat._isChannel) {
        preview = chat.description || 'Канал';
    } else if (chat.last_message) {
        preview = chat.last_message.content || getMessageTypeLabel(chat.last_message.message_type);
    } else {
        preview = 'Нет сообщений';
    }

    const time = chat.last_message ? formatTime(chat.last_message.created_at) : '';

    div.innerHTML = `
        <div class="chat-item-avatar-wrap">
            ${avatarHtml}
            ${onlineHtml}
        </div>
        <div class="chat-item-info">
            <div class="chat-item-header">
                <span class="chat-item-name">
                    ${chat._isChannel ? '<span class="channel-badge">📢</span>' : ''}
                    ${escapeHtml(chat.name || 'Чат')}
                </span>
                <span class="chat-item-time">${time}</span>
            </div>
            <div class="chat-item-preview">${escapeHtml(preview)}</div>
        </div>`;

    div.addEventListener('click', () => {
        if (chat._isChannel) {
            openChannel(chat.id);
        } else {
            openChat(chat);
        }
    });

    return div;
}

async function openChat(chat) {
    window.currentChatId = chat.id;

    document.getElementById('welcome-screen').style.display = 'none';
    document.getElementById('channel-view').style.display = 'none';
    document.getElementById('active-chat').style.display = 'flex';

    document.getElementById('chat-title').textContent = chat.name || 'Чат';
    const chatAvatar = document.getElementById('chat-avatar');
    chatAvatar.src = chat.avatar_url || '';
    chatAvatar.onerror = () => { chatAvatar.src = ''; };

    if (!chat.is_group && chat.other_user_online) {
        document.getElementById('chat-online-dot').style.display = 'block';
        document.getElementById('chat-status').textContent = 'онлайн';
    } else if (!chat.is_group) {
        document.getElementById('chat-online-dot').style.display = 'none';
        document.getElementById('chat-status').textContent = 'был(а) недавно';
    } else {
        document.getElementById('chat-online-dot').style.display = 'none';
        document.getElementById('chat-status').textContent = 'группа';
    }

    document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
    const activeItem = document.querySelector(`[data-chat-id="${chat.id}"]`);
    if (activeItem) activeItem.classList.add('active');

    if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.add('hidden');
    }

    await loadMessages(chat.id);
}

function closeChat() {
    window.currentChatId = null;
    document.getElementById('active-chat').style.display = 'none';
    document.getElementById('welcome-screen').style.display = 'flex';
    document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
    if (window.innerWidth <= 768) {
        document.getElementById('sidebar').classList.remove('hidden');
    }
}

function updateChatPreview(chatId, message) {
    const chatIndex = chatsList.findIndex(c => c.id === chatId && !c._isChannel);
    if (chatIndex !== -1) {
        chatsList[chatIndex].last_message = {
            content: message.content,
            message_type: message.message_type,
            created_at: message.created_at
        };
        const chat = chatsList.splice(chatIndex, 1)[0];
        chatsList.unshift(chat);
        renderChatsList();
    } else {
        loadChats();
    }
}

// Search
let searchTimer = null;

function showSearch() {
    const bar = document.getElementById('search-bar');
    bar.style.display = bar.style.display === 'none' ? 'block' : 'none';
    if (bar.style.display === 'block') {
        document.getElementById('search-input').focus();
    }
}

document.getElementById('search-input').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    const q = e.target.value.trim();
    if (q.length < 2) {
        document.getElementById('search-results').innerHTML = '';
        return;
    }
    searchTimer = setTimeout(() => searchUsers(q), 300);
});

async function searchUsers(q) {
    try {
        const users = await api.searchUsers(q);
        const container = document.getElementById('search-results');
        container.innerHTML = '';
        users.forEach(user => {
            const item = document.createElement('div');
            item.className = 'search-result-item';
            item.innerHTML = `
                <div class="chat-avatar-placeholder" style="width:36px;height:36px;font-size:14px">
                    ${getInitials(user.display_name)}
                </div>
                <div>
                    <div style="font-weight:600;font-size:14px">${escapeHtml(user.display_name)}</div>
                    <div style="font-size:12px;color:var(--text-muted)">@${escapeHtml(user.username)}</div>
                </div>`;
            item.addEventListener('click', () => startPrivateChat(user));
            container.appendChild(item);
        });
    } catch (e) {
        console.error(e);
    }
}

async function startPrivateChat(user) {
    try {
        const data = await api.createPrivateChat(user.id);
        document.getElementById('search-results').innerHTML = '';
        document.getElementById('search-input').value = '';
        document.getElementById('search-bar').style.display = 'none';
        await loadChats();
        const chat = chatsList.find(c => c.id === data.chat_id);
        if (chat) openChat(chat);
    } catch (e) {
        showToast('Ошибка: ' + e.message);
    }
}

// Group
let groupMembers = [];

function showGroupModal() {
    hideMenu();
    groupMembers = [];
    document.getElementById('group-name').value = '';
    document.getElementById('group-members-list').innerHTML = '';
    document.getElementById('group-search').value = '';
    document.getElementById('group-search-results').innerHTML = '';
    showModal('modal-group');
}

async function searchForGroup(q) {
    if (q.length < 2) {
        document.getElementById('group-search-results').innerHTML = '';
        return;
    }
    try {
        const users = await api.searchUsers(q);
        const container = document.getElementById('group-search-results');
        container.innerHTML = '';
        users.forEach(user => {
            if (groupMembers.find(m => m.id === user.id)) return;
            const item = document.createElement('div');
            item.className = 'search-result-item';
            item.innerHTML = `
                <div class="chat-avatar-placeholder" style="width:36px;height:36px;font-size:14px">
                    ${getInitials(user.display_name)}
                </div>
                <div style="font-size:14px">${escapeHtml(user.display_name)}</div>`;
            item.addEventListener('click', () => addGroupMember(user));
            container.appendChild(item);
        });
    } catch (e) { console.error(e); }
}

function addGroupMember(user) {
    if (groupMembers.find(m => m.id === user.id)) return;
    groupMembers.push(user);
    renderGroupMembers();
    document.getElementById('group-search-results').innerHTML = '';
    document.getElementById('group-search').value = '';
}

function removeGroupMember(userId) {
    groupMembers = groupMembers.filter(m => m.id !== userId);
    renderGroupMembers();
}

function renderGroupMembers() {
    const container = document.getElementById('group-members-list');
    container.innerHTML = '';
    groupMembers.forEach(user => {
        const tag = document.createElement('div');
        tag.className = 'member-tag';
        tag.innerHTML = `
            ${escapeHtml(user.display_name)}
            <button onclick="removeGroupMember(${user.id})">✕</button>`;
        container.appendChild(tag);
    });
}

async function createGroup() {
    const name = document.getElementById('group-name').value.trim();
    if (!name) { showToast('Введите название группы'); return; }
    if (groupMembers.length === 0) { showToast('Добавьте участников'); return; }
    try {
        const memberIds = groupMembers.map(m => m.id);
        const data = await api.createGroupChat(name, memberIds);
        closeModal();
        await loadChats();
        const chat = chatsList.find(c => c.id === data.chat_id);
        if (chat) openChat(chat);
        showToast('Группа создана!');
    } catch (e) {
        showToast('Ошибка: ' + e.message);
    }
}