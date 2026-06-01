let channelsList = [];
let currentChannelId = null;
let isSubscribed = false;

async function loadChannelsList() {
    try {
        const [myChannels, joinedChannels] = await Promise.all([
            api.getMyChannels().catch(() => []),
            api.getJoinedChannels().catch(() => [])
        ]);
        const map = new Map();
        [...myChannels, ...joinedChannels].forEach(c => map.set(c.id, c));
        channelsList = Array.from(map.values());
        return channelsList;
    } catch (e) {
        return [];
    }
}

async function openChannel(channelId) {
    window.currentChannelId = null;
    window.currentChatId = null;
    currentChannelId = channelId;

    document.getElementById('welcome-screen').style.display = 'none';
    document.getElementById('active-chat').style.display = 'flex';

    if (window.innerWidth <= 768) document.getElementById('sidebar').classList.add('hidden');

    document.querySelectorAll('.chat-item').forEach(el => el.classList.remove('active'));
    const activeItem = document.querySelector(`[data-chat-id="${channelId}"][data-is-channel="1"]`);
    if (activeItem) activeItem.classList.add('active');

    try {
        const channel = await api.getChannel(channelId);
        const joined = await api.getJoinedChannels();
        isSubscribed = joined.some(c => c.id === channelId) || channel.is_owner;

        document.getElementById('chat-title').textContent = channel.name;
        document.getElementById('chat-status').textContent = `${channel.subscribers_count} подписчиков`;
        const avatar = document.getElementById('chat-avatar');
        avatar.src = channel.avatar_url || '';
        
        const inputArea = document.getElementById('input-area');
        const joinBar = document.getElementById('join-bar');

        if (channel.is_owner) {
            inputArea.style.display = 'flex';
            joinBar.style.display = 'none';
        } else {
            inputArea.style.display = 'none';
            joinBar.style.display = 'block';
            document.getElementById('join-btn-text').textContent = isSubscribed ? 'ОТПИСАТЬСЯ' : 'ПОДПИСАТЬСЯ';
        }

        await loadChannelPosts(channelId);
    } catch (e) {
        showToast('Ошибка загрузки канала');
    }
}

async function toggleSubscription() {
    if (!currentChannelId) return;
    try {
        if (isSubscribed) {
            await api.unsubscribeFromChannel(currentChannelId);
            showToast('Вы отписались');
        } else {
            await api.subscribeToChannel(currentChannelId);
            showToast('Вы подписаны!');
        }
        await openChannel(currentChannelId);
        await loadChats();
    } catch (e) {
        showToast(e.message);
    }
}

async function loadChannelPosts(channelId) {
    try {
        const posts = await api.getChannelPosts(channelId);
        // Track views
        posts.forEach(p => api.post(`/channels/${channelId}/posts/${p.id}/view`).catch(() => {}));
        
        const messages = posts.map(p => ({
            id: p.id,
            sender_id: 0,
            sender_name: channelName = document.getElementById('chat-title').textContent,
            content: p.content,
            message_type: p.message_type,
            file_url: p.file_url,
            created_at: p.created_at,
            views_count: p.views_count,
            comments_count: p.comments_count,
            reactions: p.reactions || {},
            _isPost: true
        }));
        window.currentMessages = messages;
        renderMessages(messages);
        scrollToBottom();
    } catch (e) {}
}

function showCreateChannel() {
    hideMenu();
    document.getElementById('channel-name').value = '';
    document.getElementById('channel-username').value = '';
    document.getElementById('channel-desc').value = '';
    showModal('modal-channel');
}

async function createChannel() {
    const name = document.getElementById('channel-name').value.trim();
    if (!name) return showToast('Введите название');
    try {
        const data = await api.createChannel({ name, is_public: true });
        closeModal();
        await loadChats();
        openChannel(data.id);
    } catch (e) { showToast(e.message); }
}
